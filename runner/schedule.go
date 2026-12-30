package runner

import (
	"context"
	"sync"
	"sync/atomic"
	"time"

	"github.com/kunalgoesbyken/gostman/runner/sandbox"
	"github.com/kunalgoesbyken/gostman/wait"
)

const (
	MaxRetries = 10
	retryPause = 500 * time.Millisecond
)

type unit struct {
	iteration int
	indexes   []int
}

func planUnits(iterations, requests, parallel int) ([]unit, [][]int) {
	var units []unit
	waves := make([][]int, iterations)
	add := func(iteration int, indexes []int) {
		waves[iteration] = append(waves[iteration], len(units))
		units = append(units, unit{iteration: iteration, indexes: indexes})
	}
	for iteration := range iterations {
		if parallel <= 1 {
			add(iteration, sequence(requests))
			continue
		}
		for index := range requests {
			add(iteration, []int{index})
		}
	}
	return units, waves
}

func sequence(count int) []int {
	indexes := make([]int, count)
	for index := range indexes {
		indexes[index] = index
	}
	return indexes
}

func (s *session) spawn(ctx context.Context) (*session, error) {
	scripts, err := sandbox.Spare(ctx)
	if err != nil {
		return nil, err
	}
	return &session{scripts: scripts, policy: s.policy, values: s.values, common: s.common, library: s.library, libraryValue: s.libraryValue, hosts: s.hosts, modules: s.modules, contract: s.contract, confine: s.confine, updateSnapshots: s.updateSnapshots}, nil
}

func (s *session) crew(ctx context.Context, wanted int) []*session {
	crew := []*session{s}
	for len(crew) < wanted {
		worker, err := s.spawn(ctx)
		if err != nil {
			break
		}
		crew = append(crew, worker)
	}
	return crew
}

type schedule struct {
	planned plan
	options Options
	units   []unit
	outputs [][]Result
	halted  atomic.Bool
	ended   sync.Map
	emit    sync.Mutex
	observe func(Result)
}

func (c *schedule) record(position int, result Result) {
	c.outputs[position] = append(c.outputs[position], result)
	c.emit.Lock()
	defer c.emit.Unlock()
	c.observe(result)
}

func (c *schedule) send(ctx context.Context, worker *session, request Request) Result {
	folder := c.planned.folderNames[request.FolderID]
	result := worker.attempt(ctx, request, folder, c.options.Capture)
	tries := 1
	for tries <= c.options.Retry && result.retryable() && wait.For(ctx, retryPause*time.Duration(tries)) {
		result = worker.attempt(ctx, request, folder, c.options.Capture)
		tries++
	}
	if tries > 1 {
		result.Tries = tries
	}
	return result
}

func (r Result) retryable() bool {
	return r.Failed && !r.IsSkipped() && r.flow.Action == "" && len(r.Unresolved) == 0
}

func (c *schedule) work(ctx context.Context, worker *session, queue <-chan int) {
	repeats := worker.scripts.Limits().FlowSteps
	for position := range queue {
		current := c.units[position]
		if c.halted.Load() || ctx.Err() != nil || c.hasEnded(current) {
			continue
		}
		sent := 0
		progress := newProgress(len(current.indexes))
		for cursor := 0; cursor < len(current.indexes); {
			request := c.planned.requests[current.indexes[cursor]]
			result := c.send(ctx, worker, request)
			worker.common.publish(worker.scoped(request).plain())
			c.number(&result, current)
			sent++
			following, problem := c.follow(current, cursor, result.flow, flowStep{name: request.Name, sent: sent, repeats: repeats})
			reason := result.flow.passedOver(request.Name, result.Iteration)
			if problem != "" {
				result.flag(problem)
				reason = ""
			}
			progress.note(cursor, following, reason)
			c.record(position, result)
			if ctx.Err() != nil {
				return
			}
			if c.options.Bail && result.Failed {
				c.halted.Store(true)
				break
			}
			isLast := following >= len(current.indexes) && position == len(c.units)-1
			cursor = following
			if !isLast {
				wait.For(ctx, c.options.Delay)
			}
			if ctx.Err() != nil || c.halted.Load() {
				break
			}
		}
		c.recordPassedOver(position, current, progress)
	}
}

type unitProgress struct {
	attempted []bool
	passed    []string
}

func newProgress(size int) unitProgress {
	return unitProgress{attempted: make([]bool, size), passed: make([]string, size)}
}

func (p unitProgress) note(cursor, following int, reason string) {
	p.attempted[cursor] = true
	if reason == "" {
		return
	}
	for skipped := cursor + 1; skipped < min(following, len(p.passed)); skipped++ {
		if p.passed[skipped] == "" {
			p.passed[skipped] = reason
		}
	}
}

func (c *schedule) hasEnded(current unit) bool {
	_, ended := c.ended.Load(current.iteration)
	return ended
}

func (c *schedule) number(result *Result, current unit) {
	result.Iteration = c.options.iterationNumber(current.iteration)
	result.Label = c.options.labelFor(current.iteration)
}

func (c *schedule) recordPassedOver(position int, current unit, progress unitProgress) {
	for cursor, index := range current.indexes {
		if progress.attempted[cursor] || progress.passed[cursor] == "" {
			continue
		}
		request := c.planned.requests[index]
		result := identify(request, c.planned.folderNames[request.FolderID])
		result.Skipped = progress.passed[cursor]
		c.number(&result, current)
		c.record(position, result)
	}
}

func (s *session) runAll(ctx context.Context, planned plan, options Options, observe func(Result)) []Result {
	if observe == nil {
		observe = func(Result) {}
	}
	units, waves := planUnits(options.iterationCount(), len(planned.requests), options.Parallel)
	run := &schedule{planned: planned, options: options, units: units, outputs: make([][]Result, len(units)), observe: observe}
	crew := s.crew(ctx, min(max(options.Parallel, 1), max(len(planned.requests), 1)))
	give := s.values.giver()
	s.values.extractions.reset()
	defer s.values.extractions.reset()
	defer give(nil)
	for iteration, wave := range waves {
		if run.halted.Load() || ctx.Err() != nil {
			break
		}
		s.values.extractions.startIteration(iteration)
		give(options.givenFor(iteration))
		run.perform(ctx, crew[:min(len(crew), max(len(wave), 1))], wave)
	}
	var results []Result
	for _, output := range run.outputs {
		results = append(results, output...)
	}
	return results
}

func (c *schedule) perform(ctx context.Context, crew []*session, wave []int) {
	queue := make(chan int, len(wave))
	for _, position := range wave {
		queue <- position
	}
	close(queue)
	var group sync.WaitGroup
	for _, worker := range crew {
		group.Add(1)
		go func() {
			defer group.Done()
			c.work(ctx, worker, queue)
		}()
	}
	group.Wait()
}
