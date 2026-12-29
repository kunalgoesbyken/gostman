package core

import (
	"context"
	"sync"
)

type Core struct {
	ctx        context.Context
	contextSet chan struct{}
	ready      chan struct{}

	flightsMu      sync.Mutex
	flights        map[string]*flight
	pendingCancels []string

	noticeMu sync.Mutex
	notice   string

	quitMu        sync.Mutex
	quitCancelled []func()
}

func New() *Core {
	return &Core{
		contextSet: make(chan struct{}),
		ready:      make(chan struct{}),
		flights:    map[string]*flight{},
	}
}

func (c *Core) Attach(ctx context.Context) {
	c.ctx = ctx
	close(c.contextSet)
}

func (c *Core) Context() context.Context {
	<-c.contextSet
	return c.ctx
}

func (c *Core) Started() context.Context {
	select {
	case <-c.contextSet:
		return c.ctx
	default:
		return nil
	}
}

func (c *Core) MarkReady() {
	close(c.ready)
}

func (c *Core) AwaitReady() error {
	select {
	case <-c.ready:
		return nil
	default:
	}
	select {
	case <-c.ready:
		return nil
	case <-c.Context().Done():
		return c.Context().Err()
	}
}
