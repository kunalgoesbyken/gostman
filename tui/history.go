package tui

import (
	"fmt"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	maxHistory  = 50
	historyTime = "15:04:05"
)

type showOutcomeMsg struct {
	outcome runner.Outcome
}

func showOutcome(outcome runner.Outcome) tea.Cmd {
	return func() tea.Msg { return showOutcomeMsg{outcome: outcome} }
}

func (a app) revisit(outcome runner.Outcome) (tea.Model, tea.Cmd) {
	a.tree = a.tree.selectID(outcome.Result.ID)
	a.focus = focusResponse
	return a.showSelected().reopen(outcome)
}

type historyEntry struct {
	at      time.Time
	outcome runner.Outcome
}

type history struct {
	entries []historyEntry
}

func (h history) add(outcome runner.Outcome, at time.Time) history {
	kept := min(len(h.entries), maxHistory-1)
	entries := make([]historyEntry, 0, kept+1)
	entries = append(entries, historyEntry{at: at, outcome: outcome})
	return history{entries: append(entries, h.entries[:kept]...)}
}

type historyOverlay struct {
	entries []historyEntry
	list    picker
	shut    bool
}

func newHistoryOverlay(h history) historyOverlay {
	return historyOverlay{entries: h.entries}
}

func (o historyOverlay) update(msg tea.KeyMsg) (overlay, tea.Cmd) {
	name := msg.String()
	switch name {
	case "esc":
		o.shut = true
	case "enter":
		if len(o.entries) == 0 {
			return o, nil
		}
		o.shut = true
		return o, showOutcome(o.entries[o.list.cursor].outcome)
	default:
		o.list = o.list.key(name, len(o.entries))
	}
	return o, nil
}

func (o historyOverlay) rows() []listRow {
	rows := make([]listRow, len(o.entries))
	for index, entry := range o.entries {
		result := entry.outcome.Result
		rows[index] = listRow{
			lead:   dim.Render(entry.at.Format(historyTime)),
			method: result.Method,
			name:   result.Name,
			status: outcomeStatus(entry.outcome),
			detail: outcomeDuration(entry.outcome),
		}
	}
	return rows
}

func (o historyOverlay) view(width, height int) string {
	title := bold.Render(fmt.Sprintf("History (%d), newest first", len(o.entries)))
	if len(o.entries) == 0 {
		return block([]string{title, "", dim.Render("no sends yet")}, width, height)
	}
	return block(append([]string{title}, renderRows(o.rows(), o.list.cursor, width, height-1)...), width, height)
}

func (o historyOverlay) keys() string {
	return "j/k move  enter reopen response  esc close"
}

func (o historyOverlay) closed() bool { return o.shut }
