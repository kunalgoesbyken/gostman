package tui

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	failureIndent   = "    "
	maxFailureLines = 4
	runChromeLines  = 4
	runUpdateBuffer = 16
	collectionKind  = "Collection"
	folderKind      = "Folder"
)

type runUpdate struct {
	planned  int
	outcome  runner.Outcome
	result   bool
	finished bool
	failure  string
}

type runUpdateMsg struct {
	began  time.Time
	update runUpdate
}

type runFrameMsg struct {
	began time.Time
}

type runJob struct {
	began   time.Time
	ctx     context.Context
	cancel  context.CancelFunc
	updates chan runUpdate
}

type runResponses struct {
	mu     sync.Mutex
	latest map[string]engine.Response
}

func (r *runResponses) keep(request runner.Request, response engine.Response) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.latest[request.ID] = response
}

func (r *runResponses) take(id string) engine.Response {
	r.mu.Lock()
	defer r.mu.Unlock()
	response := r.latest[id]
	delete(r.latest, id)
	return response
}

func (j runJob) post(update runUpdate) {
	select {
	case j.updates <- update:
	case <-j.ctx.Done():
	}
}

func (j runJob) start(session *runner.Session, stored runner.Collection, options runner.Options) tea.Cmd {
	responses := &runResponses{latest: map[string]engine.Response{}}
	kept := options.Keep
	options.Keep = func(request runner.Request, response engine.Response) {
		responses.keep(request, response)
		if kept != nil {
			kept(request, response)
		}
	}
	options.OnPlanned = func(total int) { j.post(runUpdate{planned: total}) }
	go func() {
		defer close(j.updates)
		_, err := session.Run(j.ctx, stored, options, func(result runner.Result) {
			j.post(runUpdate{result: true, outcome: runner.Outcome{Result: result, Response: responses.take(result.ID)}})
		})
		session.Keep(kept)
		failure := ""
		if err != nil {
			failure = err.Error()
		}
		j.post(runUpdate{finished: true, failure: failure})
	}()
	return j.listen()
}

func (j runJob) listen() tea.Cmd {
	return func() tea.Msg {
		update, open := <-j.updates
		if !open {
			update = runUpdate{finished: true}
		}
		return runUpdateMsg{began: j.began, update: update}
	}
}

type runTarget struct {
	kind  string
	name  string
	items []runner.Listed
}

func (t tree) runTarget(row treeRow) runTarget {
	id, name := row.folder, row.name
	if !row.isFolder() {
		chain := t.chains[row.listed]
		if len(chain) == 0 {
			return runTarget{kind: collectionKind, name: "all requests", items: t.listed}
		}
		id, name = chain[len(chain)-1].id, chain[len(chain)-1].name
	}
	target := runTarget{kind: folderKind, name: name}
	for index, item := range t.listed {
		if slices.ContainsFunc(t.chains[index], func(ref folderRef) bool { return ref.id == id }) {
			target.items = append(target.items, item)
		}
	}
	return target
}

func (a app) runOptions(target runTarget) runner.Options {
	options := a.config.Run
	options.Keep = a.config.Keep
	options.Variables = a.config.Variables
	options.Only = make([]string, len(target.items))
	for index, item := range target.items {
		options.Only[index] = item.Request.ID
	}
	return options
}

func (a app) startRun() (tea.Model, tea.Cmd) {
	if a.cancelSend != nil {
		a.status = "a request is being sent, press esc to cancel it"
		return a, nil
	}
	if a.switching() {
		a.status = switchingNotice
		return a, nil
	}
	row, ok := a.tree.current()
	if !ok {
		return a, nil
	}
	target := a.tree.runTarget(row)
	if len(target.items) == 0 {
		a.status = "nothing to run"
		return a, nil
	}
	options := a.runOptions(target)
	planned, err := a.session.Planned(a.stored, options)
	if err != nil {
		a.status = err.Error()
		return a, nil
	}
	if len(planned) == 0 {
		a.status = "nothing to run"
		return a, nil
	}
	target.items = planned
	requests := make([]runner.Request, len(planned))
	for index, item := range planned {
		requests[index] = item.Request
	}
	return a.withPrompts(requests, options.DataValues(), func(a app) (app, tea.Cmd) {
		run, cmd := newRunOverlay(a.session, a.stored, options, target, a.environmentName())
		a.overlay = run
		return a, cmd
	})
}

func (a app) runMsg(msg tea.Msg) (tea.Model, tea.Cmd) {
	run, ok := a.overlay.(runOverlay)
	if !ok {
		return a, nil
	}
	update, isUpdate := msg.(runUpdateMsg)
	if isUpdate && update.began != run.state.began {
		return a, nil
	}
	if isUpdate && update.update.result && !run.state.interrupted {
		a.history = a.history.add(update.update.outcome, time.Now(), a.environmentName())
	}
	next, cmd := run.advance(msg)
	a.overlay = next
	if next.drained {
		return a.afterBusy(cmd)
	}
	return a, cmd
}

type runOverlay struct {
	state   runState
	job     runJob
	list    picker
	moved   bool
	frame   int
	shut    bool
	drained bool

	environment string
}

func newRunOverlay(session *runner.Session, stored runner.Collection, options runner.Options, target runTarget, environment string) (runOverlay, tea.Cmd) {
	ctx, cancel := context.WithCancel(context.Background())
	began := time.Now()
	run := runOverlay{
		state: newRunState(target.kind, target.name, target.items, began),
		job:   runJob{began: began, ctx: ctx, cancel: cancel, updates: make(chan runUpdate, runUpdateBuffer)},

		environment: environment,
	}
	return run, tea.Batch(run.job.start(session, stored, options), run.tick())
}

func (o runOverlay) tick() tea.Cmd {
	began := o.state.began
	return tea.Tick(frameInterval, func(time.Time) tea.Msg { return runFrameMsg{began: began} })
}

func (o runOverlay) advance(msg tea.Msg) (runOverlay, tea.Cmd) {
	switch msg := msg.(type) {
	case runUpdateMsg:
		return o.apply(msg.update)
	case runFrameMsg:
		if msg.began != o.state.began || o.state.done() {
			return o, nil
		}
		o.frame++
		return o, o.tick()
	}
	return o, nil
}

func (o runOverlay) apply(update runUpdate) (runOverlay, tea.Cmd) {
	switch {
	case update.finished:
		o.state = o.state.finished(update.failure, time.Now())
		o.drained = true
		o.job.cancel()
		if failed, ok := o.state.firstFailure(); ok && !o.moved {
			o.list.cursor = failed
		}
		return o, nil
	case update.result:
		o.state = o.state.received(update.outcome, time.Now())
	default:
		o.state = o.state.planned(update.planned)
	}
	return o, o.job.listen()
}

func (o runOverlay) update(msg tea.KeyMsg) (overlay, appStep) {
	name := msg.String()
	switch name {
	case "esc":
		return o.escape(), nil
	case "enter":
		return o.open()
	}
	next := o.list.key(name, len(o.state.rows))
	o.moved = o.moved || next != o.list
	o.list = next
	return o, nil
}

func (o runOverlay) escape() runOverlay {
	switch {
	case o.drained:
		o.shut = true
	case !o.state.interrupted:
		o.job.cancel()
		o.state = o.state.cancelled(time.Now())
	}
	return o
}

func (o runOverlay) open() (overlay, appStep) {
	row := o.state.rows[o.list.cursor]
	if !o.drained || !row.settled() {
		return o, nil
	}
	o.shut = true
	return o, revisitStep(row.outcome, o.environment)
}

func (o runOverlay) closed() bool { return o.shut }

func (o runOverlay) keys() string {
	switch {
	case o.drained:
		return "j/k move  enter open response  esc close"
	case o.state.interrupted:
		return "j/k move  stopping the run"
	}
	return "j/k move  enter open response  esc cancel run"
}

func (o runOverlay) glyph(state rowState) string {
	switch state {
	case rowRunning:
		return sendingFrame(o.frame)
	case rowPassed:
		return good.Render("✓")
	case rowFailed:
		return bad.Render("✗")
	case rowSkipped:
		return warn.Render("○")
	case rowCancelled:
		return dim.Render("×")
	}
	return dim.Render("·")
}

func failureLines(outcome runner.Outcome) []string {
	var lines []string
	for _, check := range outcome.Result.Tests {
		if !check.Passed {
			lines = append(lines, bad.Render(failureIndent+"x "+flat(failureText(check))))
		}
	}
	for _, problem := range distinctTexts(outcome.Response.Error, outcome.Result.Error, outcome.Result.Failure) {
		lines = append(lines, bad.Render(failureIndent+"error: "+flat(problem)))
	}
	if len(lines) > maxFailureLines {
		hidden := len(lines) - maxFailureLines
		lines = append(lines[:maxFailureLines], dim.Render(fmt.Sprintf("%s... %d more", failureIndent, hidden)))
	}
	return lines
}

func belowCount(state rowState, outcome runner.Outcome) int {
	switch state {
	case rowFailed:
		return len(failureLines(outcome))
	case rowSkipped:
		return 1
	}
	return 0
}

func (o runOverlay) row(row runRow) resultRow {
	view := resultRow{lead: o.glyph(row.state), method: row.listed.Request.Method, name: row.listed.Request.Name}
	if !row.settled() {
		return view
	}
	view.status, view.detail = outcomeStatus(row.outcome), outcomeDuration(row.outcome)
	view.name += iterationNote(row.outcome.Result)
	switch row.state {
	case rowFailed:
		view.below = failureLines(row.outcome)
	case rowSkipped:
		view.below = []string{warn.Render(failureIndent + flat(row.outcome.Result.Skipped))}
	}
	return view
}

func iterationNote(result runner.Result) string {
	note := ""
	if result.Iteration > 0 {
		note = fmt.Sprintf(" [iteration %d", result.Iteration)
		if result.Label != "" {
			note += ": " + result.Label
		}
		note += "]"
	}
	if result.Tries > 1 {
		note += fmt.Sprintf(" (%d tries)", result.Tries)
	}
	return note
}

func (o runOverlay) visible(width, room int) []string {
	rows := o.state.rows
	if len(rows) == 0 || room <= 0 {
		return nil
	}
	total, before := 0, 0
	for index, row := range rows {
		if index == o.list.cursor {
			before = total
		}
		total += row.height()
	}
	last := before + rows[o.list.cursor].height() - 1
	offset := scrollOffset(last, room, total)
	var shown []string
	first, line := 0, 0
	for index, row := range rows {
		height := row.height()
		if line+height > offset {
			if shown == nil {
				first = line
			}
			shown = append(shown, o.row(row).lines(width, index == o.list.cursor)...)
		}
		line += height
		if line >= offset+room {
			break
		}
	}
	return window(shown, offset-first, room)
}

func (o runOverlay) title() string {
	tally := o.state.tally()
	verb := "Running"
	switch {
	case o.state.interrupted:
		verb = "Cancelled"
	case o.state.done():
		verb = "Finished"
	}
	progress := fmt.Sprintf("  %s · %d/%d", strings.ToLower(o.state.kind), tally.completed(), len(o.state.rows))
	return bold.Render(verb+" "+clean(o.state.name)) + dim.Render(progress)
}

func (o runOverlay) summary() string {
	if o.state.failure != "" {
		return bad.Render(flat(o.state.failure))
	}
	tally := o.state.tally()
	parts := []string{fmt.Sprintf("%d passed", tally.passed), fmt.Sprintf("%d failed", tally.failed)}
	if tally.skipped > 0 {
		parts = append(parts, fmt.Sprintf("%d skipped", tally.skipped))
	}
	if tally.cancelled > 0 {
		parts = append(parts, fmt.Sprintf("%d cancelled", tally.cancelled))
	}
	if tally.notRun > 0 {
		parts = append(parts, fmt.Sprintf("%d not run", tally.notRun))
	}
	if !o.state.done() {
		return dim.Render(strings.Join(parts, ", "))
	}
	text := strings.Join(append(parts, formatElapsed(o.state.elapsed())), ", ")
	if tally.failed > 0 {
		return bad.Render(text)
	}
	return good.Render(text)
}

func formatElapsed(elapsed time.Duration) string {
	if elapsed < time.Second {
		return fmt.Sprintf("%d ms", elapsed.Milliseconds())
	}
	return fmt.Sprintf("%.1f s", elapsed.Seconds())
}

func (o runOverlay) view(width, height int) string {
	inner, rows := panelArea(width, height)
	room := max(1, rows-runChromeLines)
	body := o.visible(inner, room)
	for len(body) < room {
		body = append(body, "")
	}
	return panelBlock(append(append([]string{o.title(), ""}, body...), "", o.summary()), inner, rows)
}
