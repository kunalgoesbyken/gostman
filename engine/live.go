package engine

import (
	"context"
	"io"
	"time"
	"unicode/utf8"
)

const (
	StreamChunk = "chunk"

	liveBodyBytes = 1 << 20
)

type liveBody struct {
	out   *Batcher[StreamMessage]
	sent  int
	carry []byte
	done  bool
}

type liveReader struct {
	source io.Reader
	live   *liveBody
}

func SendLive(ctx context.Context, r Request, policy Policy, emit func([]StreamMessage)) Response {
	started := time.Now()
	live := &liveBody{out: NewBatcher(emit)}
	defer live.out.Flush()
	response := send(ctx, r, policy, live)
	response.DurationMs = time.Since(started).Milliseconds()
	return response
}

func (l *liveBody) open(response Response) {
	l.out.Add(StreamMessage{Kind: StreamOpen, Response: &response})
}

func (l *liveBody) wrap(source io.Reader) io.Reader {
	if l == nil {
		return source
	}
	return &liveReader{source: source, live: l}
}

func (r *liveReader) Read(p []byte) (int, error) {
	count, err := r.source.Read(p)
	r.live.chunk(p[:count])
	return count, err
}

func (l *liveBody) chunk(data []byte) {
	if l.done || len(data) == 0 {
		return
	}
	pending := append(l.carry, data...)
	text := pending[:wholeRunes(pending)]
	l.carry = append([]byte(nil), pending[len(text):]...)
	if !isText(text) {
		l.done = true
		return
	}
	if room := liveBodyBytes - l.sent; len(text) > room {
		text, l.done = text[:wholeRunes(text[:room])], true
	}
	l.sent += len(text)
	if len(text) > 0 {
		l.out.Add(StreamMessage{Kind: StreamChunk, Text: string(text)})
	}
}

func wholeRunes(data []byte) int {
	for back := 1; back <= min(utf8.UTFMax-1, len(data)); back++ {
		start := len(data) - back
		if utf8.RuneStart(data[start]) {
			if utf8.FullRune(data[start:]) {
				return len(data)
			}
			return start
		}
	}
	return len(data)
}
