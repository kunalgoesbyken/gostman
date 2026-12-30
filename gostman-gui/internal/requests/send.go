package requests

import (
	"github.com/kunalgoesbyken/gostman/engine"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/live"
)

func (r *Requests) SendRequest(id string, request engine.Request) SentResponse {
	ctx, release := r.core.Tracked(id, 0)
	defer release()

	return r.bodies.Detach(engine.Send(ctx, request, r.net.SendPolicy()))
}

func (r *Requests) SendRequestLive(id string, request engine.Request) SentResponse {
	ctx, release := r.core.Tracked(id, 0)
	defer release()

	return r.bodies.Detach(engine.SendLive(ctx, request, r.net.SendPolicy(), func(messages []engine.StreamMessage) {
		wailsruntime.EventsEmit(r.core.Context(), live.LiveEventName, live.StreamBatch{StreamId: id, Messages: messages})
	}))
}

func (r *Requests) CancelRequest(id string) {
	r.core.Cancel(id)
}

func (r *Requests) PrepareRequest(request engine.Request) (engine.Prepared, error) {
	return engine.Prepare(request)
}

func (r *Requests) ExpandTexts(texts []string, variables string) ([]string, error) {
	return engine.ExpandTexts(texts, variables)
}

func (r *Requests) ParseCurl(command string) (engine.CurlPaste, error) {
	return engine.ReadCurlPaste(command)
}
