package main

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/rpc"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	grpcEventName    = "grpc:events"
	streamCloseGrace = time.Second
)

var errStreamNotOpen = errors.New("that stream is not open any more")

type GrpcBatch struct {
	StreamId string      `json:"streamId"`
	Events   []rpc.Event `json:"events"`
}

var (
	liveMutex   sync.Mutex
	liveStreams = map[string]*rpc.Live{}
)

func (a *App) StreamGrpc(id string, call rpc.Call) engine.Response {
	ctx, cancel := context.WithCancel(a.ctx)
	a.track(id, cancel)
	defer a.release(id)
	defer forgetLive(id)

	emit := func(events []rpc.Event) {
		wailsruntime.EventsEmit(a.ctx, grpcEventName, GrpcBatch{StreamId: id, Events: events})
	}
	return rpc.Stream(ctx, call, a.sendPolicy(), emit, func(live *rpc.Live) { rememberLive(id, live) })
}

func (a *App) SendGrpcMessage(id, message, variables string) error {
	live := findLive(id)
	if live == nil {
		return errStreamNotOpen
	}
	live.Send(message, variables)
	return nil
}

func (a *App) EndGrpcStream(id string) error {
	live := findLive(id)
	if live == nil {
		return errStreamNotOpen
	}
	live.EndStream()
	return nil
}

func (a *App) cancelLiveStreams() {
	liveMutex.Lock()
	open := make(map[string]*rpc.Live, len(liveStreams))
	for id, live := range liveStreams {
		open[id] = live
	}
	liveMutex.Unlock()

	grace := time.After(streamCloseGrace)
	for id, live := range open {
		a.CancelRequest(id)
		select {
		case <-live.Done():
		case <-grace:
			return
		}
	}
}

func rememberLive(id string, live *rpc.Live) {
	liveMutex.Lock()
	defer liveMutex.Unlock()
	liveStreams[id] = live
}

func forgetLive(id string) {
	liveMutex.Lock()
	defer liveMutex.Unlock()
	delete(liveStreams, id)
}

func findLive(id string) *rpc.Live {
	liveMutex.Lock()
	defer liveMutex.Unlock()
	return liveStreams[id]
}
