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
	tracking bool
}

func newPacer(ratePerSecond int, started time.Time, tracking bool) *pacer {
	if ratePerSecond <= 0 {
		return nil
	}
	return &pacer{next: started, interval: time.Second / time.Duration(ratePerSecond), tracking: tracking}
}

func (p *pacer) wait(ctx context.Context) (time.Time, bool) {
	if p == nil {
		return time.Time{}, ctx.Err() == nil
	}
	slot := p.reserve(time.Now())
	if !wait.For(ctx, time.Until(slot)) {
		return time.Time{}, false
	}
	if !p.tracking {
		return time.Time{}, true
	}
	return slot, true
}

func (p *pacer) reserve(now time.Time) time.Time {
	p.mutex.Lock()
	defer p.mutex.Unlock()
	slot := p.next
	if !p.tracking && slot.Before(now) {
		slot = now
	}
	p.next = slot.Add(p.interval)
	return slot
}
