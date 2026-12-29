package tui

import (
	"cmp"
	"context"
	"fmt"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	noMatchProblem   = "no match"
	filterLimitBytes = 2 << 20
	workingNote      = "working"
)

type filterDoneMsg struct {
	rev    int
	choice runner.Choice
	err    error
}

type filterJob struct {
	rev      int
	inflight bool
	waiting  bool
	text     string
	cancel   context.CancelFunc
}

func (j filterJob) released() filterJob {
	if j.cancel != nil {
		j.cancel()
		j.cancel = nil
	}
	return j
}

func (j filterJob) stopped() filterJob {
	j.rev++
	j.waiting = false
	return j.released()
}

type pathFilter struct {
	text    string
	shown   string
	rows    []string
	problem string
	working bool
}

func jsonRows(text string) []string {
	return bodyRows(engine.Response{Body: text, ContentType: engine.ContentTypeJSON})
}

func tooLargeToFilter(size int) string {
	return fmt.Sprintf("body is %s, over the %s limit", humanSize(int64(size)), humanSize(filterLimitBytes))
}

func evaluate(ctx context.Context, picker *runner.Selector, rev int, path string) tea.Cmd {
	return func() tea.Msg {
		choice, err := picker.Choose(ctx, path)
		return filterDoneMsg{rev: rev, choice: choice, err: err}
	}
}

func (p responsePane) filtered(text string) (responsePane, tea.Cmd) {
	p.memos = &pageMemos{}
	size := len(p.outcome.Response.Body)
	switch {
	case strings.TrimSpace(text) == "":
		p.job = p.job.stopped()
		p.filter = pathFilter{}
		return p, nil
	case size > filterLimitBytes:
		p.job = p.job.stopped()
		p.filter = pathFilter{text: text, problem: tooLargeToFilter(size)}
		return p, nil
	}
	p.filter = pathFilter{text: text, shown: p.filter.shown, rows: p.filter.rows, working: true}
	p.job.rev++
	p.job.text, p.job.waiting = text, true
	return p.dispatched()
}

func (p responsePane) dispatched() (responsePane, tea.Cmd) {
	if p.job.inflight || !p.job.waiting {
		return p, nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	p.job.inflight, p.job.waiting, p.job.cancel = true, false, cancel
	return p, evaluate(ctx, p.picker, p.job.rev, p.job.text)
}

func (p responsePane) filterDone(msg filterDoneMsg) (responsePane, tea.Cmd) {
	p.job = p.job.released()
	p.job.inflight = false
	if msg.rev == p.job.rev {
		p.filter = p.filter.settled(msg)
		p.memos = &pageMemos{}
		p = p.retarget()
	}
	return p.dispatched()
}

func (f pathFilter) settled(msg filterDoneMsg) pathFilter {
	f = pathFilter{text: f.text}
	switch {
	case msg.err != nil:
		f.problem = msg.err.Error()
	case !msg.choice.Found:
		f.problem = cmp.Or(msg.choice.Reason, noMatchProblem)
	default:
		f.shown = msg.choice.JSON()
		f.rows = jsonRows(f.shown)
	}
	return f
}

func (f pathFilter) restyled() pathFilter {
	if f.rows != nil {
		f.rows = jsonRows(f.shown)
	}
	return f
}

func (f pathFilter) apply(rows []string) stageResult {
	if f.problem != "" {
		return stageResult{rows: rows, label: warn.Render("filter: " + inline(f.problem))}
	}
	label := accent.Render("filter " + inline(f.text))
	if f.working {
		label += "  " + dim.Render(workingNote)
	}
	if f.rows == nil {
		return stageResult{rows: rows, label: label}
	}
	return stageResult{rows: f.rows, label: label}
}
