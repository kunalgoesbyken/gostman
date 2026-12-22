package loadtest

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/wait"
)

const ResponseBytesReadLimit = 4 << 20

type Plan struct {
	Config  Config
	Request engine.Request
	Policy  engine.Policy
}

type run struct {
	plan      Plan
	sending   context.Context
	issuing   context.Context
	started   time.Time
	pacer     *pacer
	collected *collector
	issued    atomic.Int64
}

func Run(ctx context.Context, plan Plan, observe func(Snapshot)) (Report, error) {
	plan.Config = plan.Config.Normalized()
	if err := plan.Config.Validate(); err != nil {
		return Report{}, err
	}
	plan.Request.Options.Conditions = engine.ConditionsNone()
	if _, err := engine.Prepare(plan.Request); err != nil {
		return Report{}, err
	}
	if plan.Policy.MaxResponseBytes == 0 {
		plan.Policy.MaxResponseBytes = ResponseBytesReadLimit
	}
	issuing, release := issuingContext(ctx, plan.Config)
	defer release()

	started := time.Now()
	current := &run{
		plan:      plan,
		sending:   ctx,
		issuing:   issuing,
		started:   started,
		pacer:     newPacer(plan.Config.RatePerSecond, started, plan.Config.tracksSchedule()),
		collected: newCollector(plan.Config.FailureStatus),
	}
	current.execute(observe)
	return current.collected.report(plan.Config, time.Since(started), ctx.Err() != nil), nil
}

func issuingContext(ctx context.Context, config Config) (context.Context, context.CancelFunc) {
	if config.DurationMs > 0 {
		return context.WithTimeout(ctx, config.Duration())
	}
	return context.WithCancel(ctx)
}

func (r *run) execute(observe func(Snapshot)) {
	finished := make(chan struct{})
	var reporting sync.WaitGroup
	if observe != nil {
		reporting.Add(1)
		go func() {
			defer reporting.Done()
			r.report(finished, observe)
		}()
	}
	var workers sync.WaitGroup
	for index := range r.plan.Config.workers() {
		workers.Add(1)
		go func() {
			defer workers.Done()
			r.work(index)
		}()
	}
	workers.Wait()
	close(finished)
	reporting.Wait()
}

func (r *run) rampDelay(worker int) time.Duration {
	return r.plan.Config.Ramp() * time.Duration(worker) / time.Duration(r.plan.Config.workers())
}

func (r *run) work(worker int) {
	if stages := r.plan.Config.stages(); len(stages) > 0 {
		r.workStaged(worker, stages)
		return
	}
	if !wait.For(r.issuing, r.rampDelay(worker)) {
		return
	}
	for {
		slot, ok := r.claim()
		if !ok {
			return
		}
		r.send(slot)
	}
}

func (r *run) workStaged(worker int, stages []Stage) {
	for r.issuing.Err() == nil {
		if worker >= targetAt(stages, time.Since(r.started)) {
			wait.For(r.issuing, stagePoll)
			continue
		}
		slot, ok := r.claim()
		if !ok {
			return
		}
		r.send(slot)
	}
}

func (r *run) claim() (time.Time, bool) {
	slot, ok := r.pacer.wait(r.issuing)
	if !ok {
		return time.Time{}, false
	}
	limit := int64(r.plan.Config.Requests)
	return slot, limit == 0 || r.issued.Add(1) <= limit
}

func (r *run) send(slot time.Time) {
	begun := time.Now()
	outcome := r.transmit()
	if r.sending.Err() != nil {
		return
	}
	measured := sample{latency: time.Since(begun), outcome: outcome}
	if !slot.IsZero() {
		measured.latency = time.Since(slot)
		measured.late = begun.Sub(slot)
		measured.scheduled = true
	}
	r.collected.record(measured)
}

func (r *run) transmit() (outcome engine.Response) {
	defer func() {
		if recovered := recover(); recovered != nil {
			outcome = engine.Failure(engine.ErrorInternal, fmt.Sprintf("the request stopped on an internal error: %v", recovered))
		}
	}()
	return engine.SendLean(r.sending, r.plan.Request, r.plan.Policy)
}

func (r *run) activeWorkers(now time.Time) int {
	stages := r.plan.Config.stages()
	if len(stages) == 0 {
		return 0
	}
	return targetAt(stages, now.Sub(r.started))
}

func (r *run) report(finished <-chan struct{}, observe func(Snapshot)) {
	ticker := time.NewTicker(ProgressInterval)
	defer ticker.Stop()
	previousAt, previousTotal := r.started, int64(0)
	for {
		select {
		case <-finished:
			return
		case now := <-ticker.C:
			total, failed, p95 := r.collected.snapshot()
			observe(Snapshot{
				ElapsedMs:         now.Sub(r.started).Milliseconds(),
				DurationMs:        int64(r.plan.Config.DurationMs),
				Total:             total,
				Failed:            failed,
				RequestsPerSecond: float64(total-previousTotal) / now.Sub(previousAt).Seconds(),
				P95Ms:             toMs(p95),
				ActiveWorkers:     r.activeWorkers(now),
			})
			previousAt, previousTotal = now, total
		}
	}
}
