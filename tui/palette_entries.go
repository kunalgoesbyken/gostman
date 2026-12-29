package tui

import (
	"strings"

	tea "github.com/charmbracelet/bubbletea"
)

const paneKeep focus = -1

type paletteAction struct {
	label string
	key   string
	pane  focus
}

var paletteActions = []paletteAction{
	{"Send request", "enter", focusTree},
	{"Next environment", "E", paneKeep},
	{"Collections tab", "f1", paneKeep},
	{"Git tab", "f2", paneKeep},
	{"Help", "?", paneKeep},
	{"Copy as curl", "y", focusTree},
	{"Run folder", "R", focusTree},
	{"New request", "n", focusTree},
	{"Rename request", "r", focusTree},
	{"Delete request", "x", focusTree},
	{"History", "H", paneKeep},
	{"Variables", "V", paneKeep},
	{"Next theme", "T", paneKeep},
	{"Search response", "/", focusResponse},
	{"Quit", "q", paneKeep},
}

var keyTypes = map[string]tea.KeyType{
	"enter": tea.KeyEnter,
	"tab":   tea.KeyTab,
	"esc":   tea.KeyEscape,
	"f1":    tea.KeyF1,
	"f2":    tea.KeyF2,
}

func keyMsg(key string) tea.KeyMsg {
	if kind, known := keyTypes[key]; known {
		return tea.KeyMsg{Type: kind}
	}
	return tea.KeyMsg{Type: tea.KeyRunes, Runes: []rune(key)}
}

func (a app) paletteEntries() []paletteEntry {
	var entries []paletteEntry
	for index, item := range a.tree.listed {
		entries = append(entries, paletteEntry{
			lead: clean(item.Request.Method),
			text: a.requestPath(index),
			hint: clean(item.Request.URL),
			step: requestStep(item.Request.ID),
		})
	}
	for _, name := range a.environments {
		entries = append(entries, paletteEntry{text: "env: " + clean(name), step: environmentStep(name)})
	}
	for _, action := range paletteActions {
		entries = append(entries, paletteEntry{text: action.label, hint: action.key, step: actionStep(action)})
	}
	return entries
}

func (a app) requestPath(index int) string {
	var parts []string
	for _, ref := range a.tree.chains[index] {
		parts = append(parts, clean(ref.name))
	}
	parts = append(parts, clean(a.tree.listed[index].Request.Name))
	return strings.Join(parts, pathSeparator)
}
