package tui

import (
	tea "github.com/charmbracelet/bubbletea"
)

type confirmOverlay struct {
	question string
	yes      appStep
	done     bool
}

func newConfirm(question string, yes appStep) confirmOverlay {
	return confirmOverlay{question: question, yes: yes}
}

func (o confirmOverlay) update(msg tea.KeyMsg) (overlay, appStep) {
	switch msg.String() {
	case "y":
		o.done = true
		return o, o.yes
	case "n", "esc":
		o.done = true
	}
	return o, nil
}

func (o confirmOverlay) view(width, height int) string {
	inner, _ := panelArea(width, height)
	return panelBox(wrapRows([]string{bold.Render(clean(o.question)), "", dim.Render("y yes   n no")}, inner), inner)
}

func (o confirmOverlay) keys() string { return "y yes  n/esc no" }

func (o confirmOverlay) closed() bool { return o.done }
