package engine

import (
	"sync"
	"time"
)

const (
	batchInterval = 50 * time.Millisecond
	batchLimit    = 256
)

type Batcher[T any] struct {
	mu      sync.Mutex
	pending []T
	timer   *time.Timer
	emit    func([]T)
}

func NewBatcher[T any](emit func([]T)) *Batcher[T] {
	return &Batcher[T]{emit: emit}
}

func (b *Batcher[T]) Add(item T) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.pending = append(b.pending, item)
	if len(b.pending) >= batchLimit {
		b.flushLocked()
		return
	}
	if b.timer == nil {
		b.timer = time.AfterFunc(batchInterval, b.Flush)
	}
}

func (b *Batcher[T]) Flush() {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.flushLocked()
}

func (b *Batcher[T]) flushLocked() {
	if b.timer != nil {
		b.timer.Stop()
		b.timer = nil
	}
	if len(b.pending) == 0 {
		return
	}
	batch := b.pending
	b.pending = nil
	b.emit(batch)
}
