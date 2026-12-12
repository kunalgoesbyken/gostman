package tui

import (
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

const (
	frameInterval = 90 * time.Millisecond
	steadyFrame   = 2
)

var sendingFrames = [...]string{"▖", "▘", "▝", "▗"}

type frameMsg struct {
	seq int
}

func nextFrame(seq int) tea.Cmd {
	return tea.Tick(frameInterval, func(time.Time) tea.Msg { return frameMsg{seq: seq} })
}

func sendingFrame(frame int) string {
	return accent.Render(sendingFrames[frame%len(sendingFrames)])
}

func settledStyle(style lipgloss.Style, frame int) lipgloss.Style {
	switch frame {
	case 0:
		return style.Reverse(true).Bold(true)
	case 1:
		return style.Bold(true)
	}
	return style
}
