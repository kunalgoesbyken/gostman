package loadtest

import (
	"context"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/wait"
)

type pacer struct {
	mutex    sync.Mutex
	next     time.Time
	interval time.Duration
}

func newPacer(ratePerSecond int, started time.Time) *pacer {
	if ratePerSecond <= 0 {
		return nil
	}
	return &pacer{next: started, interval: time.Second / time.Duration(ratePerSecond)}
}

func (p *pacer) wait(ctx context.Context) bool {
	if p == nil {
		return ctx.Err() == nil
	}
	return wait.For(ctx, time.Until(p.reserve(time.Now())))
}

func (p *pacer) reserve(now time.Time) time.Time {
	p.mutex.Lock()
	defer p.mutex.Unlock()
	slot := p.next
	if slot.Before(now) {
		slot = now
	}
	p.next = slot.Add(p.interval)
	return slot
}
