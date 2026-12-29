package tui

import (
	"fmt"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	historyBytes = 128 << 20
	historyTime  = "15:04:05"
)

func revisitStep(outcome runner.Outcome, environment string) appStep {
	return func(a app) (app, tea.Cmd) { return a.revisit(outcome, environment) }
}

func (a app) revisit(outcome runner.Outcome, environment string) (app, tea.Cmd) {
	a.tree = a.tree.selectID(outcome.Result.ID)
	a.focus = focusResponse
	return a.showSelected().reopen(outcome, environment)
}

type historyEntry struct {
	at          time.Time
	environment string
	outcome     runner.Outcome
}

type history struct {
	entries []historyEntry
	limit   int
}

func newHistory(limit int) history {
	if limit <= 0 {
		limit = responses.Defaults.HistoryEntries
	}
	return history{limit: limit}
}

func sizeOf(outcome runner.Outcome) int {
	return len(outcome.Response.Body)
}

func (h history) add(outcome runner.Outcome, at time.Time, environment string) history {
	entries := make([]historyEntry, 0, min(len(h.entries)+1, h.limit))
	entries = append(entries, historyEntry{at: at, environment: environment, outcome: outcome})
	bytes := sizeOf(outcome)
	for _, entry := range h.entries {
		if len(entries) == h.limit || bytes+sizeOf(entry.outcome) > historyBytes {
			break
		}
		entries = append(entries, entry)
		bytes += sizeOf(entry.outcome)
	}
	return history{entries: entries, limit: h.limit}
}

type historyOverlay struct {
	entries []historyEntry
	list    picker
	shut    bool
}

func newHistoryOverlay(h history) historyOverlay {
	return historyOverlay{entries: h.entries}
}

func (o historyOverlay) update(msg tea.KeyMsg) (overlay, appStep) {
	name := msg.String()
	switch name {
	case "esc":
		o.shut = true
	case "enter":
		if len(o.entries) == 0 {
			return o, nil
		}
		o.shut = true
		entry := o.entries[o.list.cursor]
		return o, revisitStep(entry.outcome, entry.environment)
	default:
		o.list = o.list.key(name, len(o.entries))
	}
	return o, nil
}

func (o historyOverlay) rows(first, last int) []resultRow {
	rows := make([]resultRow, last-first)
	for index, entry := range o.entries[first:last] {
		result := entry.outcome.Result
		rows[index] = resultRow{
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
	inner, rows := panelArea(width, height)
	title := bold.Render(fmt.Sprintf("History (%d), newest first", len(o.entries)))
	if len(o.entries) == 0 {
		return panelBlock([]string{title, "", dim.Render("no sends yet")}, inner, rows)
	}
	room := max(rows-2, 0)
	first := scrollOffset(o.list.cursor, room, len(o.entries))
	last := min(first+room, len(o.entries))
	return panelBlock(append([]string{title, ""}, renderRows(o.rows(first, last), o.list.cursor-first, inner, room)...), inner, rows)
}

func (o historyOverlay) keys() string {
	return "j/k move  enter reopen response  esc close"
}

func (o historyOverlay) closed() bool { return o.shut }
