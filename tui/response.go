package tui

import (
	"cmp"
	"fmt"
	"slices"
	"strconv"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

type responseState int

const (
	responseEmpty responseState = iota
	responseSending
	responseFailed
	responseShown
)

const (
	tabBody = iota
	tabHeaders
	tabInfo
	tabCount
)

const maxHops = 10

var tabNames = [tabCount]string{"Body", "Headers", "Summary"}

type responsePane struct {
	state      responseState
	from       string
	current    string
	message    string
	statusText string
	statusCode int
	outcome    runner.Outcome
	frame      int
	seq        int
	head       []string
	pages      [tabCount][]string
	tab        int
	offsets    [tabCount]int
	size       *extent
	memos      *pageMemos
	body       rawBody
	bar        queryBar
	filter     pathFilter
	job        filterJob
	search     searchStage
	selecting  func(engine.Response) *runner.Selector
	picker     *runner.Selector
}

func newResponsePane(selecting func(engine.Response) *runner.Selector) responsePane {
	return responsePane{size: &extent{}, memos: &pageMemos{}, selecting: selecting}
}

func (p responsePane) resetQuery() responsePane {
	p.bar, p.filter, p.search = queryBar{}, pathFilter{}, searchStage{}
	p.job = p.job.stopped()
	return p
}

func (p responsePane) sending() (responsePane, tea.Cmd) {
	p = p.resetQuery()
	p.state = responseSending
	p.frame = 0
	p.seq++
	return p, nextFrame(p.seq)
}

func (p responsePane) fail(message string) responsePane {
	p = p.resetQuery()
	p.state = responseFailed
	p.message = clean(message)
	return p
}

func (p responsePane) inEnvironment(name string) responsePane {
	p.current = name
	return p
}

func (p responsePane) show(outcome runner.Outcome, environment string) (responsePane, tea.Cmd) {
	p = p.resetQuery()
	p.state = responseShown
	p.from = environment
	p.frame = 0
	p.body = newRawBody(outcome)
	p.picker = p.selecting(outcome.Response)
	p.seq++
	p.statusText = statusText(outcome.Response)
	p.statusCode = outcome.Response.StatusCode
	p.outcome = outcome
	p.offsets = [tabCount]int{}
	return p.rendered(), nextFrame(p.seq)
}

func (p responsePane) rendered() responsePane {
	p.head = outcomeHead(p.outcome)
	p.pages = [tabCount][]string{
		tabBody:    bodyRows(p.outcome.Response),
		tabHeaders: headerRows(p.outcome.Response),
		tabInfo:    infoRows(p.outcome),
	}
	p.memos = &pageMemos{}
	return p
}

func (p responsePane) restyled() responsePane {
	if p.state != responseShown {
		return p
	}
	p.filter = p.filter.restyled()
	return p.rendered()
}

func statusText(response engine.Response) string {
	label := clean(response.Status)
	if label == "" {
		label = strconv.Itoa(response.StatusCode)
	}
	parts := []string{label, fmt.Sprintf("%d ms", response.DurationMs), humanSize(response.Size)}
	if response.Truncated {
		parts = append(parts, "truncated")
	}
	return strings.Join(parts, "  ")
}

func (p responsePane) statusRow() string {
	return settledStyle(statusStyle(p.statusCode), p.frame).Render(p.statusText)
}

func (p responsePane) staleRow() []string {
	if p.state != responseShown || p.from == "" || p.from == p.current {
		return nil
	}
	return []string{dim.Render("from environment " + clean(p.from) + ", the environment is now " + clean(p.current))}
}

func (p responsePane) headLines() []string {
	return append(append([]string{p.statusRow()}, p.staleRow()...), p.head...)
}

func distinctTexts(texts ...string) []string {
	var kept []string
	for _, text := range texts {
		cleaned := strings.TrimSpace(clean(text))
		if cleaned != "" && !slices.Contains(kept, cleaned) {
			kept = append(kept, cleaned)
		}
	}
	return kept
}

func checkRows(checks []runner.Check) []string {
	if len(checks) == 0 {
		return nil
	}
	var failed []string
	passed := 0
	for _, check := range checks {
		if check.Passed {
			passed++
			continue
		}
		failed = append(failed, bad.Render("  x "+failureText(check)))
	}
	summary := fmt.Sprintf("checks: %d of %d passed", passed, len(checks))
	if len(failed) == 0 {
		return []string{good.Render(summary)}
	}
	return append([]string{bad.Render(summary)}, failed...)
}

func failureText(check runner.Check) string {
	name := clean(check.Name)
	if check.Message == "" {
		return name
	}
	return name + ": " + clean(check.Message)
}

func outcomeHead(outcome runner.Outcome) []string {
	result, response := outcome.Result, outcome.Response
	var head []string
	if result.Skipped != "" {
		head = append(head, warn.Render("skipped: "+clean(result.Skipped)))
	}
	for _, problem := range distinctTexts(response.Error, result.Error, result.Failure) {
		head = append(head, bad.Render("error: "+problem))
	}
	return append(head, checkRows(result.Tests)...)
}

func headerRows(response engine.Response) []string {
	if len(response.Headers) == 0 {
		return []string{dim.Render("(no headers)")}
	}
	rows := make([]string, len(response.Headers))
	for i, entry := range response.Headers {
		rows[i] = clean(entry.Key) + ": " + clean(entry.Value)
	}
	return rows
}

func infoLine(label, value string) string {
	return dim.Render(fmt.Sprintf("%-10s", label)) + clean(value)
}

func resolvedURL(outcome runner.Outcome) string {
	return cmp.Or(outcome.Result.ResolvedURL, outcome.Response.URL, outcome.Result.URL)
}

func infoRows(outcome runner.Outcome) []string {
	response := outcome.Response
	rows := []string{
		infoLine("URL", resolvedURL(outcome)),
		infoLine("Type", response.ShownType()),
		infoLine("Size", fmt.Sprintf("%s (%d bytes)", humanSize(response.Size), response.Size)),
		infoLine("Duration", fmt.Sprintf("%d ms", response.DurationMs)),
		infoLine("Cookies", strconv.Itoa(len(response.Cookies))),
	}
	if response.Protocol != "" {
		rows = slices.Insert(rows, 1, infoLine("Protocol", response.Protocol))
	}
	rows = append(rows, timelineRows(response.Timeline)...)
	if len(response.Unresolved) > 0 {
		rows = append(rows, warn.Render("unresolved variables: "+clean(strings.Join(response.Unresolved, ", "))))
	}
	return rows
}

func timelineRows(timeline *engine.Timeline) []string {
	if timeline == nil || len(timeline.Hops) == 0 {
		return nil
	}
	rows := []string{infoLine("Redirects", strconv.Itoa(len(timeline.Hops)-1))}
	for i, hop := range timeline.Hops {
		if i == maxHops {
			rows = append(rows, dim.Render(fmt.Sprintf("  ... %d more hops", len(timeline.Hops)-maxHops)))
			break
		}
		rows = append(rows, fmt.Sprintf("  %s %s  %d  %.0f ms", clean(hop.Method), clean(hop.URL), hop.Status, hop.TotalMs))
	}
	return rows
}

func (p responsePane) layoutKey(tab, width int) layoutKey {
	return layoutKey{tab: tab, width: width, filter: p.filter.text}
}

func (p responsePane) layoutStages(tab, width int) []rowStage {
	var stages []rowStage
	if tab == tabBody && p.filter.text != "" {
		stages = append(stages, p.filter)
	}
	return append(stages, wrapStage{width: width})
}

func (p responsePane) layout(tab, width int) stageResult {
	return p.memos.layout.get(p.layoutKey(tab, width), func() stageResult {
		return stageResult{rows: p.pages[tab]}.through(p.layoutStages(tab, width)...)
	})
}

func (p responsePane) page(tab, width int) stageResult {
	key := pageKey{layout: p.layoutKey(tab, width), query: p.search.query, current: p.search.current}
	return p.memos.page.get(key, func() stageResult {
		laidOut := p.layout(tab, width)
		if p.search.query == "" {
			return laidOut
		}
		return laidOut.through(p.search)
	})
}

func (p responsePane) update(msg tea.Msg) (responsePane, tea.Cmd) {
	switch msg := msg.(type) {
	case frameMsg:
		return p.advance(msg)
	case filterDoneMsg:
		return p.filterDone(msg)
	case tea.KeyMsg:
		return p.key(msg)
	}
	return p, nil
}

func (p responsePane) advance(msg frameMsg) (responsePane, tea.Cmd) {
	if msg.seq != p.seq {
		return p, nil
	}
	switch p.state {
	case responseSending:
		p.frame++
		return p, nextFrame(p.seq)
	case responseShown:
		if p.frame < steadyFrame {
			p.frame++
		}
		if p.frame < steadyFrame {
			return p, nextFrame(p.seq)
		}
	}
	return p, nil
}

func (p responsePane) key(key tea.KeyMsg) (responsePane, tea.Cmd) {
	if p.state != responseShown {
		return p, nil
	}
	if p.bar.isOpen() {
		return p.typing(key)
	}
	name := key.String()
	switch name {
	case "1", "2", "3":
		return p.withTab(int(name[0] - '1')), nil
	case "[":
		return p.withTab((p.tab + tabCount - 1) % tabCount), nil
	case "]":
		return p.withTab((p.tab + 1) % tabCount), nil
	case "/":
		return p.openBar(barSearch), nil
	case "f":
		return p.openFilter(), nil
	case "n":
		return p.stepSearch(1), nil
	case "N":
		return p.stepSearch(-1), nil
	case "esc":
		return p.escape()
	case "c":
		return p, p.copyBody()
	case "s":
		return p, saveBody(p.body)
	}
	page := p.bodyHeight(p.size.height)
	p.offsets[p.tab] = scrolled(p.offsets[p.tab], name, page, len(p.page(p.tab, p.size.width).rows))
	return p, nil
}

func (p responsePane) capturing() bool { return p.bar.isOpen() }

func (p responsePane) withTab(tab int) responsePane {
	p.tab = tab
	return p.retarget()
}

func (p responsePane) headRows(height int) []string {
	head := p.headLines()
	allowed := max(1, height/2)
	if len(head) <= allowed {
		return head
	}
	if allowed == 1 {
		return head[:1]
	}
	hidden := len(head) - (allowed - 1)
	return append(append([]string{}, head[:allowed-1]...), dim.Render(fmt.Sprintf("... %d more lines", hidden)))
}

func (p responsePane) bodyHeight(height int) int {
	return max(1, height-len(p.headRows(height))-1-p.bar.rows())
}

func (p responsePane) tabBar(label string, total, offset, visible int) string {
	labels := make([]string, tabCount)
	for i, name := range tabNames {
		label := fmt.Sprintf("%d %s", i+1, name)
		if i == p.tab {
			label = accent.Render("[" + label + "]")
		} else {
			label = dim.Render(" " + label + " ")
		}
		labels[i] = label
	}
	position := ""
	if total > visible {
		position = dim.Render(fmt.Sprintf("  %d-%d/%d", offset+1, min(total, offset+visible), total))
	}
	if label != "" {
		label = "  " + label
	}
	return strings.Join(labels, "") + label + position
}

func (p responsePane) view(width, height int) string {
	p.size.width, p.size.height = width, height
	switch p.state {
	case responseSending:
		return block([]string{sendingFrame(p.frame) + " " + dim.Render("sending")}, width, height)
	case responseFailed:
		return block(wordRows([]string{bad.Render(p.message)}, width), width, height)
	case responseEmpty:
		return block([]string{dim.Render("no response yet"), dim.Render("press enter on a request to send it")}, width, height)
	}
	return p.shownView(width, height)
}

func (p responsePane) shownView(width, height int) string {
	rows := p.headRows(height)
	shown := p.page(p.tab, width)
	visible := max(0, height-len(rows)-1-p.bar.rows())
	offset := max(0, min(p.offsets[p.tab], max(0, len(shown.rows)-visible)))
	rows = append(append([]string{}, rows...), p.tabBar(shown.label, len(shown.rows), offset, visible))
	if p.bar.isOpen() {
		rows = append(rows, p.bar.view(width))
	}
	return block(append(rows, window(shown.rows, offset, visible)...), width, height)
}

func (p responsePane) keys() string {
	if p.bar.isOpen() {
		return "enter keep  esc clear"
	}
	return "1/2/3 [ ] tabs  j/k up/down pgup/pgdn scroll  g/G top/bottom  / search  n/N match  f filter  c copy  s save"
}

func (p responsePane) copyBody() tea.Cmd {
	if p.body.binary {
		return func() tea.Msg { return noticeMsg("binary body, press s to save it") }
	}
	return copyText(p.body.text, humanSize(int64(len(p.body.text))))
}
