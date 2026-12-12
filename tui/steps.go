package tui

import (
	"slices"

	tea "github.com/charmbracelet/bubbletea"
)

type appStep func(a app) (app, tea.Cmd)

func emit(step appStep) tea.Cmd {
	return func() tea.Msg { return step }
}

func treeStep(edit func(tree) tree) appStep {
	return func(a app) (app, tea.Cmd) {
		a.tree = edit(a.tree)
		return a.showSelected(), nil
	}
}

func (a app) onCollections() (app, tea.Cmd) {
	if a.tab == tabCollections {
		return a, nil
	}
	return a.switchTab(tabCollections)
}

func requestStep(id string) appStep {
	return func(a app) (app, tea.Cmd) {
		a, cmd := a.onCollections()
		a.focus = focusTree
		a.tree = a.tree.selectRequest(id)
		return a.showSelected(), cmd
	}
}

func environmentStep(name string) appStep {
	return func(a app) (app, tea.Cmd) {
		index := slices.Index(a.environments, name)
		if index < 0 {
			return a, nil
		}
		return a.setEnvironment(index)
	}
}

func actionStep(action paletteAction) appStep {
	return func(a app) (app, tea.Cmd) {
		var cmd tea.Cmd
		if action.pane != paneKeep {
			a, cmd = a.onCollections()
			a.focus = action.pane
		}
		next, keyCmd := a.handleKey(keyMsg(action.key))
		return next.(app), tea.Batch(cmd, keyCmd)
	}
}
