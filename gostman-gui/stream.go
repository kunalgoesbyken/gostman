package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	streamEventName = "sse:messages"
	liveEventName   = "response:live"
)

type StreamBatch struct {
	StreamId string                 `json:"streamId"`
	Messages []engine.StreamMessage `json:"messages"`
}

func (a *App) StreamRequest(id string, request engine.Request) engine.Response {
	ctx, release := a.tracked(id, 0)
	defer release()

	return engine.Stream(ctx, request, a.sendPolicy(), func(messages []engine.StreamMessage) {
		wailsruntime.EventsEmit(a.context(), streamEventName, StreamBatch{StreamId: id, Messages: messages})
	})
}
