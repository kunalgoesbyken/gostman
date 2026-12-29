package live

import (
	"github.com/kunalgoesbyken/gostman/engine"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	streamEventName = "sse:messages"
	LiveEventName   = "response:live"
)

type StreamBatch struct {
	StreamId string                 `json:"streamId"`
	Messages []engine.StreamMessage `json:"messages"`
}

func (t *Streams) StreamRequest(id string, request engine.Request) engine.Response {
	ctx, release := t.core.Tracked(id, 0)
	defer release()

	return engine.Stream(ctx, request, t.net.SendPolicy(), func(messages []engine.StreamMessage) {
		wailsruntime.EventsEmit(t.core.Context(), streamEventName, StreamBatch{StreamId: id, Messages: messages})
	})
}
