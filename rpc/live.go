package rpc

import (
	"context"
	"errors"
	"fmt"
	"io"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/dynamicpb"
)

const (
	EventOpen       = "open"
	EventSent       = "sent"
	EventMessage    = "message"
	EventHeaders    = "headers"
	EventHalfClosed = "halfClosed"
	EventError      = "error"
	EventEnd        = "end"
)

type Outcome struct {
	Code     int    `json:"code"`
	Name     string `json:"name"`
	Message  string `json:"message,omitempty"`
	Reason   string `json:"reason"`
	Messages int    `json:"messages"`
}

type Event struct {
	Kind       string               `json:"kind"`
	At         int64                `json:"at"`
	Index      int                  `json:"index,omitempty"`
	Text       string               `json:"text,omitempty"`
	LimitMs    int64                `json:"limitMs,omitempty"`
	Unresolved []string             `json:"unresolved,omitempty"`
	Headers    []engine.HeaderEntry `json:"headers,omitempty"`
	Trailers   []engine.HeaderEntry `json:"trailers,omitempty"`
	Outcome    *Outcome             `json:"outcome,omitempty"`
}

type Live struct {
	stream     grpc.ClientStream
	method     protoreflect.MethodDescriptor
	format     format
	out        *engine.Batcher[Event]
	done       chan struct{}
	mu         sync.Mutex
	halfClosed bool
	finished   bool
	sent       int
}

func Stream(ctx context.Context, call Call, policy engine.Policy, emit func([]Event), ready func(*Live)) engine.Response {
	started := time.Now()
	out := engine.NewBatcher(emit)
	defer out.Flush()
	response := stream(ctx, call, policy, out, ready)
	response.DurationMs = time.Since(started).Milliseconds()
	return response
}

func liveDuration(policy engine.Policy, options engine.Options) time.Duration {
	if options.TimeoutMs > 0 {
		return policy.Timeout(options)
	}
	return policy.StreamDuration(options)
}

func stream(parent context.Context, call Call, policy engine.Policy, out *engine.Batcher[Event], ready func(*Live)) engine.Response {
	if call.Target.Options.RPCTransport != engine.TransportGRPC {
		return classify(parent, configError("a live stream needs the gRPC transport, because gRPC-web and Connect cannot send and receive at the same time")).response()
	}
	expansion, err := newExpansion(call.Target)
	if err != nil {
		return classify(parent, err).response()
	}
	session, err := openWith(call.Target, expansion, policy)
	if err != nil {
		return classify(parent, err).response()
	}
	defer session.close()

	limit := liveDuration(policy, call.Target.Options)
	timed, stop := context.WithTimeout(parent, limit)
	defer stop()

	ctx, method, format, err := session.resolve(timed, call.Method)
	if err != nil {
		return classify(timed, err).response()
	}
	if !method.IsStreamingClient() && !method.IsStreamingServer() {
		return classify(timed, configError("%s takes one request and gives one reply, so use Send", method.FullName())).response()
	}
	var first []proto.Message
	if !method.IsStreamingClient() {
		if first, err = format.requests(method, expansion.Text(call.Message)); err != nil {
			return classify(timed, err).response()
		}
	}
	if err := expansion.Err(); err != nil {
		return classify(timed, configError("%v", err)).response()
	}

	ctx, halt := context.WithCancel(ctx)
	defer halt()
	opened, err := session.newStream(ctx, method)
	if err != nil {
		return classify(timed, err).response()
	}

	live := &Live{stream: opened, method: method, format: format, out: out, done: make(chan struct{})}
	defer close(live.done)
	if ready != nil {
		ready(live)
	}
	live.emit(Event{Kind: EventOpen, LimitMs: limit.Milliseconds(), Unresolved: expansion.Missing()})
	if !method.IsStreamingClient() {
		live.mu.Lock()
		live.write(first, nil)
		live.closeSend()
		live.mu.Unlock()
	}

	outcome, header, trailer := live.receive(timed, parent, halt, policy, call.Target.Options)
	live.mu.Lock()
	live.finished = true
	live.emit(Event{Kind: EventEnd, Trailers: flatten(trailer), Outcome: &outcome})
	live.mu.Unlock()
	return liveResponse(session.conn.target.address, outcome, header, trailer, expansion.Missing())
}

func (l *Live) emit(event Event) {
	event.At = time.Now().UnixMilli()
	l.out.Add(event)
}

func (l *Live) receive(timed, parent context.Context, halt context.CancelFunc, policy engine.Policy, options engine.Options) (Outcome, metadata.MD, metadata.MD) {
	maxMessages := engine.EventLimit(options)
	maxBytes := policy.ResponseLimit()
	var size int64
	count := 0
	reason := ""
	last := status.New(codes.OK, "")
	headersShown := false
	for reason == "" {
		reply := dynamicpb.NewMessage(l.method.Output())
		if err := l.stream.RecvMsg(reply); err != nil {
			if !errors.Is(err, io.EOF) {
				last = status.Convert(err)
			}
			break
		}
		if !headersShown {
			l.showHeaders()
			headersShown = true
		}
		encoded, err := l.format.encode(reply)
		if err != nil {
			last = status.New(codes.Internal, fmt.Sprintf("a response message cannot be shown as JSON: %v", err))
			reason = engine.EndFailed
			break
		}
		count++
		size += int64(len(encoded))
		l.emit(Event{Kind: EventMessage, Index: count, Text: string(encoded)})
		if count >= maxMessages {
			reason = engine.EndMaxEvents
		} else if size > maxBytes {
			reason = engine.EndMaxBytes
		}
	}
	if reason != "" {
		halt()
		if last.Code() == codes.OK {
			last = status.New(codes.Canceled, "")
		}
	}
	if !headersShown {
		l.showHeaders()
	}
	header, _ := l.stream.Header()
	var trailer metadata.MD
	if reason == "" {
		trailer = l.stream.Trailer()
		reason = endReason(timed, parent, last)
	}
	outcome := Outcome{Code: int(last.Code()), Name: codeName(last.Code()), Message: last.Message(), Reason: reason, Messages: count}
	return outcome, header, trailer
}

func (l *Live) showHeaders() {
	if header, err := l.stream.Header(); err == nil && len(header) > 0 {
		l.emit(Event{Kind: EventHeaders, Headers: flatten(header)})
	}
}

func endReason(timed, parent context.Context, last *status.Status) string {
	switch {
	case errors.Is(parent.Err(), context.Canceled):
		return engine.EndCancelled
	case errors.Is(timed.Err(), context.DeadlineExceeded):
		return engine.EndMaxDuration
	case last.Code() != codes.OK:
		return engine.EndFailed
	default:
		return engine.EndClosed
	}
}

func (l *Live) Send(message, variables string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.finished {
		return
	}
	if err := l.sendable(); err != nil {
		l.fail(err)
		return
	}
	expansion, err := engine.NewExpansion(variables)
	if err != nil {
		l.fail(configError("%v", err))
		return
	}
	requests, err := l.format.requests(l.method, expansion.Text(message))
	if err == nil {
		err = expansion.Err()
	}
	if err != nil {
		l.fail(err)
		return
	}
	l.write(requests, expansion.Missing())
}

func (l *Live) sendable() error {
	if !l.method.IsStreamingClient() {
		return configError("%s sends its one request when the stream opens", l.method.FullName())
	}
	if l.halfClosed {
		return configError("this side already ended the stream, so it cannot send more")
	}
	return nil
}

func (l *Live) write(requests []proto.Message, unresolved []string) {
	for _, request := range requests {
		text, err := l.format.encode(request)
		if err != nil {
			l.fail(configError("the message cannot be shown as JSON: %v", err))
			return
		}
		l.sent++
		l.emit(Event{Kind: EventSent, Index: l.sent, Text: string(text), Unresolved: unresolved})
		unresolved = nil
		if err := l.stream.SendMsg(request); err != nil {
			if errors.Is(err, io.EOF) {
				err = errors.New("the server has finished the stream, so the message was not delivered")
			}
			l.fail(err)
			return
		}
	}
}

func (l *Live) fail(err error) {
	l.emit(Event{Kind: EventError, Text: err.Error()})
}

func (l *Live) closeSend() {
	if l.halfClosed {
		return
	}
	l.halfClosed = true
	l.stream.CloseSend()
	l.emit(Event{Kind: EventHalfClosed})
}

func (l *Live) EndStream() {
	l.mu.Lock()
	defer l.mu.Unlock()
	if !l.finished {
		l.closeSend()
	}
}

func (l *Live) Done() <-chan struct{} {
	return l.done
}

func liveResponse(address string, outcome Outcome, header, trailer metadata.MD, unresolved []string) engine.Response {
	finished := &exchange{header: header, trailer: trailer, status: status.New(codes.Code(outcome.Code), outcome.Message)}
	response := finished.response(address)
	response.Body = ""
	response.Size = 0
	response.StreamEnd = outcome.Reason
	response.Unresolved = unresolved
	return response
}
