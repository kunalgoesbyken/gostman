package live

import (
	"context"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const wsPendingLimit = 4 << 20

type frameFeed struct {
	ctx     context.Context
	id      string
	limit   int
	batcher *engine.Batcher[struct{}]

	mu      sync.Mutex
	frames  []WSFrame
	size    int
	dropped int
}

func newFrameFeed(ctx context.Context, id string, limit int) *frameFeed {
	f := &frameFeed{ctx: ctx, id: id, limit: limit}
	f.batcher = engine.NewBatcher(func([]struct{}) { f.emit() })
	return f
}

func (f *frameFeed) add(frame WSFrame) {
	f.mu.Lock()
	f.frames = append(f.frames, frame)
	f.size += len(frame.Data)
	for f.size > f.limit && len(f.frames) > 1 {
		f.size -= len(f.frames[0].Data)
		f.frames[0] = WSFrame{}
		f.frames = f.frames[1:]
		f.dropped++
	}
	f.mu.Unlock()
	f.batcher.Add(struct{}{})
}

func (f *frameFeed) flush() {
	f.batcher.Flush()
}

func (f *frameFeed) emit() {
	f.mu.Lock()
	frames, dropped := f.frames, f.dropped
	f.frames, f.size, f.dropped = nil, 0, 0
	f.mu.Unlock()
	if len(frames) == 0 && dropped == 0 {
		return
	}
	wailsruntime.EventsEmit(f.ctx, wsMessageEventName, WSMessageEvent{ConnectionId: f.id, Frames: frames, Dropped: dropped})
}
