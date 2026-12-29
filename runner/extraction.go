package runner

import (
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

func (v *values) resetExtractions() {
	v.mu.Lock()
	defer v.mu.Unlock()
	v.extracted, v.iteration = map[string]int{}, 0
}

func (v *values) startIteration(iteration int) {
	v.mu.Lock()
	defer v.mu.Unlock()
	v.iteration = iteration
}

func (v *values) settleExtraction(scripts *sandbox.Sandbox, found extraction) (scopedWrites, error) {
	v.mu.Lock()
	defer v.mu.Unlock()
	var settled extractionSettled
	if err := scripts.Call(sandbox.SettleExtraction, &settled, v.extracted, found, v.iteration); err != nil {
		return nil, err
	}
	v.extracted = settled.History
	return settled.Clears, nil
}
