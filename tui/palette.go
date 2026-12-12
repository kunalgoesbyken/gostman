package tui

import (
	"cmp"
	"slices"
	"strings"
	"unicode/utf8"

	tea "github.com/charmbracelet/bubbletea"
)

const (
	paletteWidth  = 64
	paletteRows   = 10
	palettePrompt = "> "
	paletteChrome = 2
	leadGap       = "  "
	pathSeparator = " / "
	rulerGlyph    = "─"
)

type paletteEntry struct {
	lead string
	text string
	hint string
	step appStep
}

func (e paletteEntry) label() string {
	if e.lead == "" {
		return e.text
	}
	return e.lead + leadGap + e.text
}

func (e paletteEntry) haystack() string {
	return e.label() + string(fieldSeparator) + e.hint
}

type paletteHit struct {
	entry  paletteEntry
	score  int
	marked map[int]bool
}

func (h paletteHit) row() listRow {
	return listRow{
		label:   h.entry.label(),
		leadLen: utf8.RuneCountInString(h.entry.lead),
		lead:    methodStyle(h.entry.lead),
		hint:    h.entry.hint,
		marked:  h.marked,
	}
}

func rankEntries(entries []paletteEntry, query string) []paletteHit {
	var hits []paletteHit
	for _, entry := range entries {
		if score, positions, ok := fuzzyScore(query, entry.haystack()); ok {
			hits = append(hits, paletteHit{entry: entry, score: score, marked: positionSet(positions)})
		}
	}
	slices.SortStableFunc(hits, func(a, b paletteHit) int { return cmp.Compare(b.score, a.score) })
	return hits
}

type palette struct {
	entries []paletteEntry
	input   queryInput
	hits    []paletteHit
	cursor  int
	done    bool
}

func newPalette(entries []paletteEntry) palette {
	return palette{entries: entries, hits: rankEntries(entries, "")}
}

func (p palette) update(msg tea.KeyMsg) (overlay, tea.Cmd) {
	switch msg.String() {
	case "esc":
		p.done = true
	case "enter":
		return p.choose()
	case "up", "ctrl+p":
		p = p.move(-1)
	case "down", "ctrl+n":
		p = p.move(1)
	case "pgup":
		p = p.move(-paletteRows)
	case "pgdown":
		p = p.move(paletteRows)
	default:
		p = p.retype(msg)
	}
	return p, nil
}

func (p palette) choose() (overlay, tea.Cmd) {
	if p.cursor >= len(p.hits) {
		return p, nil
	}
	p.done = true
	return p, emit(p.hits[p.cursor].entry.step)
}

func (p palette) move(delta int) palette {
	p.cursor = max(0, min(p.cursor+delta, len(p.hits)-1))
	return p
}

func (p palette) retype(msg tea.KeyMsg) palette {
	input, edited := p.input.edit(msg)
	if !edited {
		return p
	}
	p.input = input
	p.hits = rankEntries(p.entries, input.text)
	p.cursor = 0
	return p
}

func (p palette) view(width, height int) string {
	inner := max(1, min(paletteWidth, width)-borderSize)
	visible := max(1, min(paletteRows, height-borderSize-paletteChrome))
	rows := []string{p.input.line(palettePrompt, true), dim.Render(strings.Repeat(rulerGlyph, inner))}
	rows = append(rows, p.listRows(inner, visible)...)
	return focused.Width(inner).Render(strings.Join(rows, "\n"))
}

func (p palette) listRows(width, visible int) []string {
	if len(p.hits) == 0 {
		return []string{dim.Render("no matches")}
	}
	offset := scrollOffset(p.cursor, visible, len(p.hits))
	var rows []string
	for index := offset; index < min(len(p.hits), offset+visible); index++ {
		rows = append(rows, p.hits[index].row().render(width, index == p.cursor))
	}
	return rows
}

func (p palette) keys() string { return "type to search  ↑/↓ move  enter run  esc close" }

func (p palette) closed() bool { return p.done }
