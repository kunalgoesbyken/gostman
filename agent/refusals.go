package agent

import (
	"slices"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
)

type refusals struct {
	mu        sync.Mutex
	approvals Approvals
	known     map[string]bool
	warn      func(error)
	failure   string
}

func newRefusals(approvals Approvals, warn func(error)) *refusals {
	return &refusals{approvals: approvals, known: map[string]bool{}, warn: warn}
}

func (r *refusals) record(host string) {
	exact, err := engine.ExactHost(host)
	if err != nil {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.known[exact] {
		return
	}
	r.known[exact] = true
	listed := r.approvals.Refused()
	if slices.Contains(listed, exact) {
		return
	}
	if len(listed) >= mostRefused {
		listed = listed[len(listed)-mostRefused+1:]
	}
	r.save(append(listed, exact))
}

func (r *refusals) settle(permitted func(host string) bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	listed := r.approvals.Refused()
	kept := slices.DeleteFunc(slices.Clone(listed), permitted)
	if len(kept) != len(listed) {
		r.save(kept)
	}
	r.known = map[string]bool{}
	for _, host := range kept {
		r.known[host] = true
	}
}

func (r *refusals) save(hosts []string) {
	err := r.approvals.write(refusedSuffix, hosts)
	if err == nil {
		r.failure = ""
		return
	}
	if err.Error() != r.failure {
		r.failure = err.Error()
		r.warn(err)
	}
}
