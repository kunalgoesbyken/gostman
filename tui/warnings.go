package tui

import (
	"io"
	"strings"
	"sync"

	tea "github.com/charmbracelet/bubbletea"
)

type warnedMsg string

type Warnings struct {
	out     io.Writer
	mu      sync.Mutex
	active  bool
	pending []string
	ready   chan struct{}
	stop    chan struct{}
}

func NewWarnings(out io.Writer) *Warnings {
	return &Warnings{out: out, ready: make(chan struct{}, 1), stop: make(chan struct{})}
}

func (w *Warnings) Write(text []byte) (int, error) {
	w.mu.Lock()
	if w.active {
		w.pending = append(w.pending, string(text))
		w.signal()
		w.mu.Unlock()
		return len(text), nil
	}
	w.mu.Unlock()
	return w.out.Write(text)
}

func (w *Warnings) signal() {
	select {
	case w.ready <- struct{}{}:
	default:
	}
}

func (w *Warnings) begin() {
	if w != nil {
		w.mu.Lock()
		defer w.mu.Unlock()
		w.active = true
	}
}

func (w *Warnings) end() {
	if w != nil {
		w.mu.Lock()
		defer w.mu.Unlock()
		w.active = false
		close(w.stop)
		for _, line := range w.pending {
			io.WriteString(w.out, line)
		}
		w.pending = nil
	}
}

func (w *Warnings) take() (string, bool) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if len(w.pending) == 0 {
		return "", false
	}
	line := w.pending[0]
	w.pending = w.pending[1:]
	if len(w.pending) > 0 {
		w.signal()
	}
	return strings.TrimSpace(line), true
}

func (w *Warnings) wait() tea.Cmd {
	if w == nil {
		return nil
	}
	return func() tea.Msg {
		for {
			select {
			case <-w.ready:
				if line, ok := w.take(); ok {
					return warnedMsg(line)
				}
			case <-w.stop:
				return nil
			}
		}
	}
}
