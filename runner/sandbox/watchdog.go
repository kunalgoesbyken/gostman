package sandbox

import (
	"context"
	"runtime"
	"runtime/metrics"
	"sync"
	"time"

	"github.com/dop251/goja"
)

const (
	memoryAllowance = 512 << 20
	memoryInterval  = 50 * time.Millisecond

	liveHeapMetric    = "/gc/heap/live:bytes"
	heapObjectsMetric = "/memory/classes/heap/objects:bytes"
)

type watchdog struct {
	mutex    sync.Mutex
	released bool
	vm       *goja.Runtime
	timer    *time.Timer
	ticker   *time.Ticker
	done     chan struct{}
	detach   func() bool
}

func readMetric(name string) uint64 {
	sample := []metrics.Sample{{Name: name}}
	metrics.Read(sample)
	return sample[0].Value.Uint64()
}

func liveHeap() uint64 {
	return readMetric(liveHeapMetric)
}

func overCeiling(ceiling uint64) bool {
	if readMetric(heapObjectsMetric) <= ceiling {
		return false
	}
	runtime.GC()
	return liveHeap() > ceiling
}

func watch(ctx context.Context, vm *goja.Runtime, limit time.Duration) *watchdog {
	guard := &watchdog{vm: vm, ticker: time.NewTicker(memoryInterval), done: make(chan struct{})}
	guard.timer = time.AfterFunc(limit, func() { guard.interrupt(errExpired) })
	guard.detach = context.AfterFunc(ctx, func() { guard.interrupt(ctx.Err()) })
	ceiling := liveHeap() + memoryAllowance
	go guard.audit(ceiling)
	return guard
}

func (w *watchdog) audit(ceiling uint64) {
	for {
		select {
		case <-w.done:
			return
		case <-w.ticker.C:
			if overCeiling(ceiling) {
				w.interrupt(errMemory)
				return
			}
		}
	}
}

func (w *watchdog) interrupt(reason error) {
	w.mutex.Lock()
	defer w.mutex.Unlock()
	if !w.released {
		w.vm.Interrupt(reason)
	}
}

func (w *watchdog) release() {
	w.mutex.Lock()
	defer w.mutex.Unlock()
	w.released = true
	w.detach()
	w.timer.Stop()
	w.ticker.Stop()
	close(w.done)
	w.vm.ClearInterrupt()
}
