package engine

import (
	"context"
	"errors"
	"io"
	"net/http"
	"time"
)

const (
	ProtocolSSE = "sse"

	StreamOpen     = "open"
	StreamEvent    = "event"
	StreamWait     = "wait"
	StreamEnd      = "end"
	StreamResponse = "response"

	EndClosed      = "closed"
	EndCancelled   = "cancelled"
	EndMaxEvents   = "maxEvents"
	EndMaxBytes    = "maxBytes"
	EndMaxDuration = "maxDuration"
	EndFailed      = "failed"

	mediaEventStream  = "text/event-stream"
	headerLastEventID = "Last-Event-ID"

	defaultStreamEvents   = 10_000
	maxStreamEvents       = 100_000
	defaultStreamDuration = 5 * time.Minute
	defaultRetry          = 3 * time.Second
	minRetry              = 100 * time.Millisecond
	maxReconnects         = 25
	eventOverheadBytes    = 96
	tooManyReconnects     = "the server closed the stream too many times"
	readBufferBytes       = 32 << 10
)

type StreamMessage struct {
	Kind     string    `json:"kind"`
	Event    *Event    `json:"event,omitempty"`
	Response *Response `json:"response,omitempty"`
	RetryMs  int64     `json:"retryMs,omitempty"`
	Attempt  int       `json:"attempt,omitempty"`
	Reason   string    `json:"reason,omitempty"`
	Detail   string    `json:"detail,omitempty"`
	Text     string    `json:"text,omitempty"`
}

type stream struct {
	request    Request
	policy     Policy
	out        *Batcher[StreamMessage]
	parser     eventParser
	maxEvents  int
	maxBytes   int64
	events     int
	bytes      int64
	emitted    int64
	attempt    int
	unresolved []string
	simulation *simulation
	proxy      *ProxyUse
	endAttempt context.CancelFunc
}

func Stream(ctx context.Context, r Request, policy Policy, emit func([]StreamMessage)) Response {
	started := time.Now()
	s := &stream{
		request:   r,
		policy:    policy,
		out:       NewBatcher(emit),
		maxEvents: EventLimit(r.Options),
		maxBytes:  policy.ResponseLimit(),
	}
	defer s.out.Flush()

	ctx, cancel := context.WithTimeout(ctx, policy.StreamDuration(r.Options))
	defer cancel()

	response := s.run(ctx)
	response.Simulated = s.simulation.report()
	response.Proxy = s.proxy.Decision()
	response.DurationMs = time.Since(started).Milliseconds()
	if response.Unresolved == nil {
		response.Unresolved = s.unresolved
	}
	return response
}

func (p Policy) StreamDuration(options Options) time.Duration {
	duration := defaultStreamDuration
	if options.StreamMaxSeconds > 0 {
		duration = time.Duration(options.StreamMaxSeconds) * time.Second
	}
	if p.MaxStreamDuration > 0 && duration > p.MaxStreamDuration {
		return p.MaxStreamDuration
	}
	return duration
}

func EventLimit(options Options) int {
	if options.StreamMaxEvents <= 0 {
		return defaultStreamEvents
	}
	return min(options.StreamMaxEvents, maxStreamEvents)
}

func (s *stream) release() {
	if s.endAttempt != nil {
		s.endAttempt()
	}
}

func (s *stream) run(ctx context.Context) Response {
	defer s.release()
	incoming, cookies, failure := s.dial(ctx)
	if failure != nil {
		return *failure
	}
	if !carriesEvents(incoming) {
		defer incoming.Body.Close()
		return collect(ctx, incoming, cookies, s.maxBytes, nil)
	}

	response := streamResponse(incoming, cookies)
	reason, detail := s.read(ctx, incoming, response)
	for s.shouldReconnect(ctx, reason) {
		if s.attempt >= maxReconnects {
			reason, detail = EndFailed, tooManyReconnects
			break
		}
		if !s.pause(ctx) {
			reason, detail = endReason(ctx, ctx.Err())
			break
		}
		next, nextCookies, failure := s.dial(ctx)
		if failure != nil {
			reason, detail = endReason(ctx, errors.New(failure.Body))
			break
		}
		if !carriesEvents(next) {
			next.Body.Close()
			reason, detail = EndFailed, next.Status
			break
		}
		reason, detail = s.read(ctx, next, streamResponse(next, nextCookies))
	}
	s.out.Add(StreamMessage{Kind: StreamEnd, Reason: reason, Detail: detail})
	response.Size = s.bytes
	response.StreamEnd = reason
	return response
}

func (s *stream) dial(ctx context.Context) (*http.Response, *cookieLog, *Response) {
	s.release()
	var attempt context.Context
	attempt, s.endAttempt = context.WithCancel(ctx)
	setup, err := newExchange(attempt, s.request, s.policy, newRecorder(s.policy.RevealSecrets))
	if err != nil {
		failure := setupFailure(err)
		return nil, nil, &failure
	}
	s.unresolved, s.simulation, s.proxy = setup.unresolved, setup.simulation, setup.proxy
	if s.parser.lastID != "" {
		setup.request.Header.Set(headerLastEventID, s.parser.lastID)
	}
	incoming, err := setup.client.Do(setup.request)
	if err != nil {
		failure := classify(ctx, err)
		return nil, nil, &failure
	}
	return incoming, setup.cookies, nil
}

func carriesEvents(incoming *http.Response) bool {
	return incoming.StatusCode == http.StatusOK && MediaType(incoming.Header.Get(HeaderContentType), nil) == mediaEventStream
}

func streamResponse(incoming *http.Response, cookies *cookieLog) Response {
	cookies.record(incoming)
	response := describe(incoming, cookies)
	response.ContentType = mediaEventStream
	response.BodyEncoding = EncodingUTF8
	response.Protocol = ProtocolSSE
	return response
}

func (s *stream) read(ctx context.Context, incoming *http.Response, opened Response) (string, string) {
	defer incoming.Body.Close()
	s.out.Add(StreamMessage{Kind: StreamOpen, Response: &opened})
	buffer := make([]byte, readBufferBytes)
	for {
		count, err := incoming.Body.Read(buffer)
		if reason, done := s.accept(buffer[:count]); done {
			return reason, ""
		}
		if err != nil {
			return endReason(ctx, err)
		}
	}
}

func (s *stream) accept(chunk []byte) (string, bool) {
	room := s.maxBytes - s.bytes
	capped := int64(len(chunk)) > room
	if capped {
		chunk = chunk[:room]
	}
	s.bytes += int64(len(chunk))
	for _, event := range s.parser.feed(chunk) {
		s.events++
		event.Index = s.events
		s.out.Add(StreamMessage{Kind: StreamEvent, Event: &event})
		s.emitted += int64(len(event.Type) + len(event.ID) + len(event.Data) + eventOverheadBytes)
		if s.events >= s.maxEvents {
			return EndMaxEvents, true
		}
		if s.emitted > s.maxBytes {
			return EndMaxBytes, true
		}
	}
	if capped {
		return EndMaxBytes, true
	}
	return "", false
}

func endReason(ctx context.Context, err error) (string, string) {
	switch {
	case errors.Is(err, io.EOF):
		return EndClosed, ""
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		return EndMaxDuration, ""
	case errors.Is(ctx.Err(), context.Canceled):
		return EndCancelled, ""
	default:
		return EndFailed, err.Error()
	}
}

func (s *stream) shouldReconnect(ctx context.Context, reason string) bool {
	return s.request.Options.StreamReconnect && ctx.Err() == nil && (reason == EndClosed || reason == EndFailed)
}

func (s *stream) pause(ctx context.Context) bool {
	delay := defaultRetry
	if s.parser.retryMs > 0 {
		delay = time.Duration(s.parser.retryMs) * time.Millisecond
	}
	delay = max(delay, minRetry, s.policy.MinStreamRetry)
	s.attempt++
	s.out.Add(StreamMessage{Kind: StreamWait, RetryMs: delay.Milliseconds(), Attempt: s.attempt})

	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-timer.C:
		return true
	case <-ctx.Done():
		return false
	}
}
