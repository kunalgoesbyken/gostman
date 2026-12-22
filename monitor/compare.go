package monitor

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strconv"
	"time"
)

const (
	ChangeAdded   = "added"
	ChangeRemoved = "removed"
	ChangeChanged = "changed"

	DurationSlower = "slower"
	DurationFaster = "faster"

	StateSkipped    = "skipped"
	StateHandled    = "handled"
	StateFailed     = "failed"
	StatePassed     = "passed"
	StateNoResponse = "no response"
)

//go:embed compare.json
var compareJSON []byte

type compareLimits struct {
	DurationChangePercent int64 `json:"durationChangePercent"`
	DurationChangeMs      int64 `json:"durationChangeMs"`
	ErrorStatus           int   `json:"errorStatus"`
	MaxRequests           int   `json:"maxRequests"`
	ListedChanges         int   `json:"listedChanges"`
}

var limits = loadLimits()

func loadLimits() compareLimits {
	var loaded compareLimits
	if err := json.Unmarshal(compareJSON, &loaded); err != nil {
		panic(err)
	}
	return loaded
}

func ListedChanges() int {
	return limits.ListedChanges
}

type Change struct {
	Name        string
	Kind        string
	Previous    Entry
	Current     Entry
	Status      bool
	Outcome     bool
	Duration    string
	NewFailures []string
	Fixed       []string
	Regression  bool
}

type Comparison struct {
	PreviousID          string
	PreviousStartedAt   time.Time
	PreviousEnvironment string
	Environment         string
	ByName              bool
	TooLarge            bool
	Unchanged           int
	Changes             []Change
}

func (e Entry) State() string {
	switch {
	case e.Skipped:
		return StateSkipped
	case e.Handled:
		return StateHandled
	case e.Failed:
		return StateFailed
	}
	return StatePassed
}

func (e Entry) StatusLabel() string {
	switch {
	case e.Skipped:
		return StateSkipped
	case e.StatusCode > 0:
		return strconv.Itoa(e.StatusCode)
	}
	return StateNoResponse
}

func (e Entry) answered() bool {
	return !e.Skipped && e.StatusCode > 0
}

func (c Comparison) Regressions() int {
	count := 0
	for _, change := range c.Changes {
		if change.Regression {
			count++
		}
	}
	return count
}

func (c Comparison) Count(kind string) int {
	count := 0
	for _, change := range c.Changes {
		if change.Kind == kind {
			count++
		}
	}
	return count
}

func keyOf(entry Entry, byName bool) string {
	if byName || entry.ID == "" {
		return "name:" + entry.Name
	}
	return "id:" + strconv.Itoa(entry.Iteration) + ":" + entry.ID
}

func keyed(entries []Entry, byName bool) ([]string, map[string]Entry) {
	order := make([]string, 0, len(entries))
	table := make(map[string]Entry, len(entries))
	seen := map[string]int{}
	for _, entry := range entries {
		base := keyOf(entry, byName)
		seen[base]++
		key := fmt.Sprintf("%s#%d", base, seen[base])
		order = append(order, key)
		table[key] = entry
	}
	return order, table
}

func lacksID(entries []Entry) bool {
	for _, entry := range entries {
		if entry.ID == "" {
			return true
		}
	}
	return false
}

func namesOf(failures []FailedCheck) map[string]bool {
	names := make(map[string]bool, len(failures))
	for _, failure := range failures {
		names[failure.Name] = true
	}
	return names
}

func newly(from, to []FailedCheck) []string {
	known := namesOf(from)
	var names []string
	for _, failure := range to {
		if !known[failure.Name] {
			names = append(names, failure.Name)
			known[failure.Name] = true
		}
	}
	return names
}

func durationChange(previous, current Entry) string {
	if !previous.answered() || !current.answered() {
		return ""
	}
	delta := current.DurationMs - previous.DurationMs
	size := max(delta, -delta)
	if size < limits.DurationChangeMs || size*100 < limits.DurationChangePercent*previous.DurationMs {
		return ""
	}
	if delta > 0 {
		return DurationSlower
	}
	return DurationFaster
}

func compareEntries(previous, current Entry) (Change, bool) {
	change := Change{
		Name:        current.Name,
		Kind:        ChangeChanged,
		Previous:    previous,
		Current:     current,
		Status:      previous.StatusLabel() != current.StatusLabel(),
		Outcome:     previous.State() != current.State(),
		Duration:    durationChange(previous, current),
		NewFailures: newly(previous.Failures, current.Failures),
		Fixed:       newly(current.Failures, previous.Failures),
	}
	change.Regression = (current.Failed && !previous.Failed) ||
		len(change.NewFailures) > 0 ||
		(change.Status && previous.answered() && previous.StatusCode < limits.ErrorStatus) ||
		change.Duration == DurationSlower
	return change, change.Status || change.Outcome || change.Duration != "" || len(change.NewFailures) > 0 || len(change.Fixed) > 0
}

func Compare(previous, current Record) Comparison {
	comparison := Comparison{
		PreviousID:          previous.ID,
		PreviousStartedAt:   previous.StartedAt,
		PreviousEnvironment: previous.Environment,
		Environment:         current.Environment,
		Changes:             []Change{},
	}
	if len(previous.Requests) > limits.MaxRequests || len(current.Requests) > limits.MaxRequests {
		comparison.TooLarge = true
		return comparison
	}
	comparison.ByName = lacksID(previous.Requests) || lacksID(current.Requests)
	_, before := keyed(previous.Requests, comparison.ByName)
	order, after := keyed(current.Requests, comparison.ByName)
	for _, key := range order {
		entry := after[key]
		earlier, found := before[key]
		if !found {
			comparison.Changes = append(comparison.Changes, Change{Name: entry.Name, Kind: ChangeAdded, Current: entry})
			continue
		}
		delete(before, key)
		if change, changed := compareEntries(earlier, entry); changed {
			comparison.Changes = append(comparison.Changes, change)
		} else {
			comparison.Unchanged++
		}
	}
	removed, _ := keyed(previous.Requests, comparison.ByName)
	for _, key := range removed {
		if entry, left := before[key]; left {
			comparison.Changes = append(comparison.Changes, Change{Name: entry.Name, Kind: ChangeRemoved, Previous: entry})
		}
	}
	return comparison
}
