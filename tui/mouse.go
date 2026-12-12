package tui

import tea "github.com/charmbracelet/bubbletea"

func wheelDelta(msg tea.MouseMsg) int {
	if msg.Action != tea.MouseActionPress {
		return 0
	}
	switch msg.Button {
	case tea.MouseButtonWheelUp:
		return -wheelStep
	case tea.MouseButtonWheelDown:
		return wheelStep
	}
	return 0
}

func isLeftPress(msg tea.MouseMsg) bool {
	return msg.Action == tea.MouseActionPress && msg.Button == tea.MouseButtonLeft
}

func (a app) handleMouse(msg tea.MouseMsg) (tea.Model, tea.Cmd) {
	if a.tooSmall() || a.capturing() {
		return a, nil
	}
	if delta := wheelDelta(msg); delta != 0 {
		return a.wheel(msg.X, msg.Y, delta)
	}
	if isLeftPress(msg) && !a.showHelp {
		return a.click(msg.X, msg.Y)
	}
	return a, nil
}

func (a app) wheel(x, y, delta int) (tea.Model, tea.Cmd) {
	l := a.layout()
	switch {
	case a.showHelp:
		a.helpOffset += delta
		return a.clampHelp(), nil
	case a.tab == tabGit:
		var cmd tea.Cmd
		a.git, cmd = a.git.scrollAt(x-l.body.x, y-l.body.y, delta, l.body.w, l.body.h)
		return a, cmd
	}
	owner, found := l.paneAt(x, y)
	if !found {
		return a, nil
	}
	switch owner {
	case focusTree:
		a.tree = a.tree.scrollBy(delta, l.panes[focusTree].inner().h)
	case focusRequest:
		a.request = a.request.scrollBy(delta)
	case focusResponse:
		a.response = a.response.scrollBy(delta)
	}
	return a, nil
}

func (a app) click(x, y int) (tea.Model, tea.Cmd) {
	l := a.layout()
	switch {
	case l.collectionsTab.contains(x, y):
		return a.switchTab(tabCollections)
	case l.gitTab.contains(x, y):
		return a.switchTab(tabGit)
	case a.tab != tabCollections:
		return a, nil
	}
	owner, found := l.paneAt(x, y)
	if !found {
		return a, nil
	}
	a.focus = owner
	if inner := l.panes[focusTree].inner(); owner == focusTree && inner.contains(x, y) {
		a.tree = a.tree.pick(y-inner.y, inner.h)
		return a.showSelected(), nil
	}
	return a, nil
}
