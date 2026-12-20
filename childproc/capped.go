package childproc

import "bytes"

type CappedBuffer struct {
	buffer    bytes.Buffer
	limit     int
	truncated bool
}

func Capped(limit int) *CappedBuffer {
	return &CappedBuffer{limit: limit}
}

func (b *CappedBuffer) Write(data []byte) (int, error) {
	kept := data
	if room := max(b.limit-b.buffer.Len(), 0); room < len(data) {
		kept = data[:room]
		b.truncated = true
	}
	b.buffer.Write(kept)
	return len(data), nil
}

func (b *CappedBuffer) Bytes() []byte {
	return b.buffer.Bytes()
}

func (b *CappedBuffer) String() string {
	return b.buffer.String()
}

func (b *CappedBuffer) Truncated() bool {
	return b.truncated
}
