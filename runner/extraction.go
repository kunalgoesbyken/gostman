package runner

import (
	"sync"

	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

type extractionMiss struct {
	Name   string `json:"name"`
	Scope  string `json:"scope"`
	Reason string `json:"reason"`
}

type extraction struct {
	Writes  scopedWrites        `json:"writes"`
	Written map[string][]string `json:"written"`
	Missed  []extractionMiss    `json:"missed"`
}

type extractionSettled struct {
	History map[string]int `json:"history"`
	Clears  scopedWrites   `json:"clears"`
}

type extractionLedger struct {
	mu        sync.Mutex
	extracted map[string]int
	iteration int
}

func (l *extractionLedger) reset() {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.extracted, l.iteration = map[string]int{}, 0
}

func (l *extractionLedger) startIteration(iteration int) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.iteration = iteration
}

func (l *extractionLedger) settle(scripts *sandbox.Sandbox, found extraction) (scopedWrites, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	var settled extractionSettled
	if err := scripts.Call(sandbox.SettleExtraction, &settled, l.extracted, found, l.iteration); err != nil {
		return nil, err
	}
	l.extracted = settled.History
	return settled.Clears, nil
}
