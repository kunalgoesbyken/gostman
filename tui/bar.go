package tui

import (
	"github.com/charmbracelet/bubbles/textinput"
	tea "github.com/charmbracelet/bubbletea"
)

type barMode int

const (
	barClosed barMode = iota
	barSearch
	barFilter
)

type barKind struct{ prompt, placeholder string }

var barKinds = map[barMode]barKind{
	barSearch: {prompt: "/ ", placeholder: "search this tab"},
	barFilter: {prompt: "filter ", placeholder: ".items[0].name  .items[].id  .[\"a.b\"]"},
}

type queryBar struct {
	mode  barMode
	input textinput.Model
}

func openBar(mode barMode) queryBar {
	kind := barKinds[mode]
	input := textinput.New()
	input.Prompt = kind.prompt
	input.Placeholder = kind.placeholder
	input.CharLimit = noLimit
	input.Focus()
	return queryBar{mode: mode, input: input}
}

func (b queryBar) isOpen() bool { return b.mode != barClosed }

func (b queryBar) rows() int {
	if b.isOpen() {
		return 1
	}
	return 0
}

func (b queryBar) view(width int) string {
	b.input.Width = max(1, width-len(b.input.Prompt)-1)
	return b.input.View()
}

func (p responsePane) openBar(mode barMode) responsePane {
	p.bar = openBar(mode)
	return p
}

func (p responsePane) openFilter() responsePane {
	if p.tab != tabBody {
		return p
	}
	return p.openBar(barFilter)
}

func (p responsePane) typing(key tea.KeyMsg) responsePane {
	switch key.String() {
	case "esc":
		mode := p.bar.mode
		p.bar = queryBar{}
		return p.clear(mode)
	case "enter":
		p.bar = queryBar{}
		return p
	}
	p.bar.input, _ = p.bar.input.Update(key)
	return p.query(p.bar.mode, p.bar.input.Value())
}

func (p responsePane) query(mode barMode, text string) responsePane {
	switch mode {
	case barSearch:
		p.search = searchStage{query: text}
	case barFilter:
		p.filter = newPathFilter(text, p.body)
		p.offsets[tabBody] = 0
	}
	return p.retarget()
}

func (p responsePane) clear(mode barMode) responsePane {
	return p.query(mode, "")
}

func (p responsePane) escape() responsePane {
	if p.search.query != "" {
		return p.clear(barSearch)
	}
	if p.filter.text != "" {
		return p.clear(barFilter)
	}
	return p
}
