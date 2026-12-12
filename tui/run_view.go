package tui

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	failureIndent   = "    "
	maxFailureLines = 4
	runChromeLines  = 4
	collectionKind  = "Collection"
	folderKind      = "Folder"
)

type runStepMsg struct {
	began   time.Time
	index   int
	outcome runner.Outcome
	aborted bool
}

type runFrameMsg struct {
	began time.Time
}

type runJob struct {
	began   time.Time
	session *runner.Session
	ctx     context.Context
	cancel  context.CancelFunc
}

func (j runJob) step(index int, listed runner.Listed) tea.Cmd {
	return func() tea.Msg {
		if j.ctx.Err() != nil {
			return runStepMsg{began: j.began, index: index, aborted: true}
		}
		outcome := j.session.Send(j.ctx, listed.Request, listed.Folder, nil)
		return runStepMsg{began: j.began, index: index, outcome: outcome, aborted: j.ctx.Err() != nil}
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

func (a app) startRun() (tea.Model, tea.Cmd) {
	if a.cancelSend != nil {
		a.status = "a request is being sent, press esc to cancel it"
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
	run, cmd := newRunOverlay(a.session, target)
	a.overlay = run
	return a, cmd
}

func (a app) runMsg(msg tea.Msg) (tea.Model, tea.Cmd) {
	run, ok := a.overlay.(runOverlay)
	if !ok {
		return a, nil
	}
	step, isStep := msg.(runStepMsg)
	if isStep && step.began != run.state.began {
		return a, nil
	}
	if isStep && !step.aborted {
		a.history = a.history.add(step.outcome, time.Now())
	}
	next, cmd := run.advance(msg)
	a.overlay = next
	return a, cmd
}

type runOverlay struct {
	state runState
	job   runJob
	list  picker
	moved bool
	frame int
	shut  bool
}

func newRunOverlay(session *runner.Session, target runTarget) (runOverlay, tea.Cmd) {
	ctx, cancel := context.WithCancel(context.Background())
	began := time.Now()
	run := runOverlay{
		state: newRunState(target.kind, target.name, target.items, began),
		job:   runJob{began: began, session: session, ctx: ctx, cancel: cancel},
	}
	return run.begin(0)
}

func (o runOverlay) begin(index int) (runOverlay, tea.Cmd) {
	o.state = o.state.started(index)
	if !o.moved {
		o.list.cursor = index
	}
	return o, tea.Batch(o.job.step(index, o.state.rows[index].listed), o.tick())
}

func (o runOverlay) tick() tea.Cmd {
	began := o.state.began
	return tea.Tick(frameInterval, func(time.Time) tea.Msg { return runFrameMsg{began: began} })
}

func (o runOverlay) advance(msg tea.Msg) (runOverlay, tea.Cmd) {
	switch msg := msg.(type) {
	case runStepMsg:
		o.state = o.state.finished(msg.index, msg.outcome, msg.aborted, time.Now())
		return o.proceed()
	case runFrameMsg:
		if msg.began != o.state.began || o.state.done() {
			return o, nil
		}
		o.frame++
		return o, o.tick()
	}
	return o, nil
}

func (o runOverlay) proceed() (runOverlay, tea.Cmd) {
	if index, ok := o.state.next(); ok {
		return o.begin(index)
	}
	o.job.cancel()
	if failed, ok := o.state.firstFailure(); ok && !o.moved {
		o.list.cursor = failed
	}
	return o, nil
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
	case o.state.done():
		o.shut = true
	case !o.state.interrupted:
		o.job.cancel()
		o.state = o.state.cancelled(time.Now())
	}
	return o
}

func (o runOverlay) open() (overlay, appStep) {
	row := o.state.rows[o.list.cursor]
	if !o.state.done() || !row.settled() {
		return o, nil
	}
	o.shut = true
	return o, revisitStep(row.outcome)
}

func (o runOverlay) closed() bool { return o.shut }

func (o runOverlay) keys() string {
	if o.state.done() {
		return "j/k move  enter open response  esc close"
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

func (o runOverlay) row(row runRow) resultRow {
	view := resultRow{lead: o.glyph(row.state), method: row.listed.Request.Method, name: row.listed.Request.Name}
	if !row.settled() {
		return view
	}
	view.status, view.detail = outcomeStatus(row.outcome), outcomeDuration(row.outcome)
	switch row.state {
	case rowFailed:
		view.below = failureLines(row.outcome)
	case rowSkipped:
		view.below = []string{warn.Render(failureIndent + flat(row.outcome.Result.Skipped))}
	}
	return view
}

func (o runOverlay) rows() []resultRow {
	rows := make([]resultRow, len(o.state.rows))
	for index, row := range o.state.rows {
		rows[index] = o.row(row)
	}
	return rows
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
	tally := o.state.tally()
	parts := []string{fmt.Sprintf("%d passed", tally.passed), fmt.Sprintf("%d failed", tally.failed)}
	if tally.skipped > 0 {
		parts = append(parts, fmt.Sprintf("%d skipped", tally.skipped))
	}
	if tally.cancelled > 0 {
		parts = append(parts, fmt.Sprintf("%d cancelled", tally.cancelled))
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
	body := renderRows(o.rows(), o.list.cursor, inner, room)
	for len(body) < room {
		body = append(body, "")
	}
	return panelBlock(append(append([]string{o.title(), ""}, body...), "", o.summary()), inner, rows)
}
