package tui

import (
	"slices"
	"time"

	"github.com/kunalgoesbyken/gostman/runner"
)

type rowState int

const (
	rowPending rowState = iota
	rowRunning
	rowPassed
	rowFailed
	rowSkipped
	rowCancelled
)

type runRow struct {
	listed  runner.Listed
	state   rowState
	outcome runner.Outcome
}

func (r runRow) settled() bool {
	return r.state == rowPassed || r.state == rowFailed || r.state == rowSkipped
}

func classify(outcome runner.Outcome) rowState {
	switch {
	case outcome.Result.IsSkipped():
		return rowSkipped
	case outcome.Result.Failed:
		return rowFailed
	}
	return rowPassed
}

type runTally struct {
	passed, failed, skipped, cancelled int
}

func (t runTally) completed() int { return t.passed + t.failed + t.skipped }

type runState struct {
	kind        string
	name        string
	rows        []runRow
	interrupted bool
	began       time.Time
	ended       time.Time
}

func newRunState(kind, name string, items []runner.Listed, now time.Time) runState {
	rows := make([]runRow, len(items))
	for index, item := range items {
		rows[index] = runRow{listed: item}
	}
	return runState{kind: kind, name: name, rows: rows, began: now}
}

func (s runState) change(index int, apply func(*runRow)) runState {
	s.rows = slices.Clone(s.rows)
	apply(&s.rows[index])
	return s
}

func (s runState) settle(now time.Time) runState {
	if s.done() && s.ended.IsZero() {
		s.ended = now
	}
	return s
}

func (s runState) started(index int) runState {
	return s.change(index, func(row *runRow) { row.state = rowRunning })
}

func (s runState) finished(index int, outcome runner.Outcome, aborted bool, now time.Time) runState {
	if s.rows[index].state != rowRunning {
		return s
	}
	return s.change(index, func(row *runRow) {
		row.outcome = outcome
		row.state = classify(outcome)
		if aborted {
			row.state = rowCancelled
		}
	}).settle(now)
}

func (s runState) cancelled(now time.Time) runState {
	s.rows = slices.Clone(s.rows)
	s.interrupted = true
	for index := range s.rows {
		if s.rows[index].state == rowPending {
			s.rows[index].state = rowCancelled
		}
	}
	return s.settle(now)
}

func (s runState) next() (int, bool) {
	index := slices.IndexFunc(s.rows, func(row runRow) bool { return row.state == rowPending })
	return index, index >= 0
}

func (s runState) done() bool {
	return !slices.ContainsFunc(s.rows, func(row runRow) bool { return row.state == rowPending || row.state == rowRunning })
}

func (s runState) firstFailure() (int, bool) {
	index := slices.IndexFunc(s.rows, func(row runRow) bool { return row.state == rowFailed })
	return index, index >= 0
}

func (s runState) tally() runTally {
	var tally runTally
	for _, row := range s.rows {
		switch row.state {
		case rowPassed:
			tally.passed++
		case rowFailed:
			tally.failed++
		case rowSkipped:
			tally.skipped++
		case rowCancelled:
			tally.cancelled++
		}
	}
	return tally
}

func (s runState) elapsed() time.Duration {
	return s.ended.Sub(s.began)
}
