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

var tabNames = [tabCount]string{"Body", "Headers", "Info"}

type responsePane struct {
	state      responseState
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
	wrapped    *wrapCache
}

type wrapCache struct {
	width int
	rows  []string
}

func newResponsePane() responsePane { return responsePane{size: &extent{}} }

func (p responsePane) sending() (responsePane, tea.Cmd) {
	p.state = responseSending
	p.frame = 0
	p.seq++
	return p, nextFrame(p.seq)
}

func (p responsePane) fail(message string) responsePane {
	p.state = responseFailed
	p.message = clean(message)
	return p
}

func (p responsePane) show(outcome runner.Outcome) (responsePane, tea.Cmd) {
	p.state = responseShown
	p.frame = 0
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
	p.wrapped = &wrapCache{}
	return p
}

func (p responsePane) restyled() responsePane {
	if p.state != responseShown {
		return p
	}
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

func (p responsePane) headLines() []string {
	return append([]string{p.statusRow()}, p.head...)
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
		infoLine("Protocol", response.Protocol),
		infoLine("Type", response.ContentType),
		infoLine("Size", fmt.Sprintf("%s (%d bytes)", humanSize(response.Size), response.Size)),
		infoLine("Duration", fmt.Sprintf("%d ms", response.DurationMs)),
		infoLine("Cookies", strconv.Itoa(len(response.Cookies))),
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

func (p responsePane) pageRows(tab, width int) []string {
	if tab != tabBody {
		return wrapRows(p.pages[tab], width)
	}
	if p.wrapped.rows == nil || p.wrapped.width != width {
		p.wrapped.width, p.wrapped.rows = width, wrapRows(p.pages[tab], width)
	}
	return p.wrapped.rows
}

func (p responsePane) update(msg tea.Msg) (responsePane, tea.Cmd) {
	switch msg := msg.(type) {
	case frameMsg:
		return p.advance(msg)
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
	name := key.String()
	switch name {
	case "1", "2", "3":
		p.tab = int(name[0] - '1')
	case "[":
		p.tab = (p.tab + tabCount - 1) % tabCount
	case "]":
		p.tab = (p.tab + 1) % tabCount
	default:
		page := p.bodyHeight(p.size.height)
		p.offsets[p.tab] = scrolled(p.offsets[p.tab], name, page, len(p.pageRows(p.tab, p.size.width)))
	}
	return p, nil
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
	return max(1, height-len(p.headRows(height))-1)
}

func (p responsePane) tabBar(width, total, offset, visible int) string {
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
	return strings.Join(labels, "") + position
}

func (p responsePane) view(width, height int) string {
	p.size.width, p.size.height = width, height
	switch p.state {
	case responseSending:
		return block([]string{sendingFrame(p.frame) + " " + dim.Render("sending")}, width, height)
	case responseFailed:
		return block(wrapRows([]string{bad.Render(p.message)}, width), width, height)
	case responseEmpty:
		return block([]string{dim.Render("no response yet"), dim.Render("press enter on a request to send it")}, width, height)
	}
	return p.shownView(width, height)
}

func (p responsePane) shownView(width, height int) string {
	rows := p.headRows(height)
	page := p.pageRows(p.tab, width)
	visible := max(0, height-len(rows)-1)
	offset := max(0, min(p.offsets[p.tab], max(0, len(page)-visible)))
	rows = append(append([]string{}, rows...), p.tabBar(width, len(page), offset, visible))
	return block(append(rows, window(page, offset, visible)...), width, height)
}

func (p responsePane) keys() string {
	return "1/2/3 [ ] tabs  j/k up/down pgup/pgdn scroll  g/G top/bottom"
}
