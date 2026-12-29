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
	rowNotRun
)

type runRow struct {
	listed  runner.Listed
	state   rowState
	outcome runner.Outcome
	below   int
}

func (r runRow) open() bool {
	return r.state == rowPending || r.state == rowRunning
}

func (r runRow) settled() bool {
	return r.state == rowPassed || r.state == rowFailed || r.state == rowSkipped
}

func (r runRow) height() int { return 1 + r.below }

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
	passed, failed, skipped, cancelled, notRun int
}

func (t runTally) completed() int { return t.passed + t.failed + t.skipped }

func (t *runTally) count(state rowState, step int) {
	switch state {
	case rowPassed:
		t.passed += step
	case rowFailed:
		t.failed += step
	case rowSkipped:
		t.skipped += step
	case rowCancelled:
		t.cancelled += step
	case rowNotRun:
		t.notRun += step
	}
}

type runState struct {
	kind        string
	name        string
	rows        []runRow
	counts      runTally
	unsettled   int
	cursor      int
	running     int
	interrupted bool
	failure     string
	began       time.Time
	ended       time.Time
}

func newRunState(kind, name string, items []runner.Listed, now time.Time) runState {
	rows := make([]runRow, len(items))
	for index, item := range items {
		rows[index] = runRow{listed: item}
	}
	state := runState{kind: kind, name: name, rows: rows, unsettled: len(rows), running: -1, began: now}
	state.advance()
	return state
}

func (s *runState) advance() {
	for s.cursor < len(s.rows) && !s.rows[s.cursor].open() {
		s.cursor++
	}
	if s.running >= 0 && s.rows[s.running].state == rowRunning {
		return
	}
	s.running = -1
	for index := s.cursor; index < len(s.rows); index++ {
		if s.rows[index].state == rowPending {
			s.rows[index].state = rowRunning
			s.running = index
			return
		}
	}
}

func (s runState) planned(total int) runState {
	base := len(s.rows)
	if base == 0 || total <= base || total%base != 0 {
		return s
	}
	for index := base; index < total; index++ {
		s.rows = append(s.rows, runRow{listed: s.rows[index%base].listed})
	}
	s.unsettled += total - base
	return s
}

func (s *runState) close(index int, state rowState) {
	s.rows[index].state = state
	s.counts.count(state, 1)
	s.unsettled--
}

func (s runState) settle(now time.Time) runState {
	if s.done() && s.ended.IsZero() {
		s.ended = now
	}
	return s
}

func (s runState) received(outcome runner.Outcome, now time.Time) runState {
	if s.interrupted {
		return s
	}
	index := slices.IndexFunc(s.rows[s.cursor:], func(row runRow) bool {
		return row.open() && row.listed.Request.ID == outcome.Result.ID
	})
	if index < 0 {
		listed := runner.Listed{Folder: outcome.Result.Folder, Request: runner.Request{ID: outcome.Result.ID, Name: outcome.Result.Name, Method: outcome.Result.Method}}
		s.rows = append(s.rows, runRow{listed: listed, state: rowPending})
		s.unsettled++
		index = len(s.rows) - 1
	} else {
		index += s.cursor
	}
	state := classify(outcome)
	s.rows[index].outcome = outcome
	s.rows[index].below = belowCount(state, outcome)
	s.close(index, state)
	s.advance()
	return s.settle(now)
}

func (s runState) finished(failure string, now time.Time) runState {
	s.failure = failure
	s.leave(rowNotRun)
	return s.settle(now)
}

func (s runState) cancelled(now time.Time) runState {
	s.interrupted = true
	s.leave(rowCancelled)
	return s.settle(now)
}

func (s *runState) leave(state rowState) {
	if s.interrupted {
		state = rowCancelled
	}
	for index := s.cursor; index < len(s.rows); index++ {
		if s.rows[index].open() {
			s.close(index, state)
		}
	}
	s.running = -1
}

func (s runState) done() bool { return s.unsettled == 0 }

func (s runState) firstFailure() (int, bool) {
	index := slices.IndexFunc(s.rows, func(row runRow) bool { return row.state == rowFailed })
	return index, index >= 0
}

func (s runState) tally() runTally { return s.counts }

func (s runState) elapsed() time.Duration {
	return s.ended.Sub(s.began)
}
