package core

import (
	"context"
	"slices"
	"time"
)

const maxPendingCancels = 256

type flight struct {
	cancel context.CancelFunc
}

func (c *Core) Cancel(id string) {
	c.flightsMu.Lock()
	defer c.flightsMu.Unlock()
	if current, ok := c.flights[id]; ok {
		current.cancel()
		return
	}
	if slices.Contains(c.pendingCancels, id) {
		return
	}
	if len(c.pendingCancels) == maxPendingCancels {
		c.pendingCancels = c.pendingCancels[1:]
	}
	c.pendingCancels = append(c.pendingCancels, id)
}

func (c *Core) Abort(id string) {
	c.flightsMu.Lock()
	defer c.flightsMu.Unlock()
	if current, ok := c.flights[id]; ok {
		current.cancel()
	}
}

func (c *Core) Tracked(id string, timeout time.Duration) (context.Context, func()) {
	_ = c.AwaitReady()
	var ctx context.Context
	var cancel context.CancelFunc
	if timeout > 0 {
		ctx, cancel = context.WithTimeout(c.Context(), timeout)
	} else {
		ctx, cancel = context.WithCancel(c.Context())
	}
	own := c.track(id, cancel)
	return ctx, func() { c.release(id, own) }
}

func (c *Core) track(id string, cancel context.CancelFunc) *flight {
	c.flightsMu.Lock()
	defer c.flightsMu.Unlock()
	own := &flight{cancel: cancel}
	c.flights[id] = own
	if index := slices.Index(c.pendingCancels, id); index >= 0 {
		c.pendingCancels = slices.Delete(c.pendingCancels, index, index+1)
		cancel()
	}
	return own
}

func (c *Core) release(id string, own *flight) {
	c.flightsMu.Lock()
	defer c.flightsMu.Unlock()
	own.cancel()
	if c.flights[id] == own {
		delete(c.flights, id)
	}
}
