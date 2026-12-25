package live

import (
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

func (g *GrpcStream) StreamGrpc(id string, call rpc.Call) engine.Response {
	ctx, release := g.core.Tracked(id, 0)
	defer release()
	defer forgetLive(id)

	emit := func(events []rpc.Event) {
		wailsruntime.EventsEmit(g.core.Context(), grpcEventName, GrpcBatch{StreamId: id, Events: events})
	}
	return rpc.Stream(ctx, call, g.net.SendPolicy(), emit, func(live *rpc.Live) { rememberLive(id, live) })
}

func (g *GrpcStream) SendGrpcMessage(id, message, variables string) error {
	live := findLive(id)
	if live == nil {
		return errStreamNotOpen
	}
	live.Send(message, variables)
	return nil
}

func (g *GrpcStream) EndGrpcStream(id string) error {
	live := findLive(id)
	if live == nil {
		return errStreamNotOpen
	}
	live.EndStream()
	return nil
}

func (g *GrpcStream) cancelLiveStreams() {
	liveMutex.Lock()
	open := make(map[string]*rpc.Live, len(liveStreams))
	for id, live := range liveStreams {
		open[id] = live
	}
	liveMutex.Unlock()

	grace := time.After(streamCloseGrace)
	for id, live := range open {
		g.core.Abort(id)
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
