package tui

import (
	"fmt"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
)

const filterPrompt = "/ "

type rowAnchor struct {
	id     string
	folder bool
}

type treeFilter struct {
	query    string
	typing   bool
	matched  map[int]int
	anchor   rowAnchor
	anchored bool
}

func (t tree) filtering() bool { return t.filter.query != "" }

func (t tree) isCollapsed(id string) bool { return t.collapsed[id] && !t.filtering() }

func (t tree) visible(index int) bool {
	if !t.filtering() {
		return true
	}
	_, ok := t.filter.matched[index]
	return ok
}

func (t tree) haystack(index int) string {
	request := t.listed[index].Request
	fields := []string{request.Name, request.Method, request.URL}
	for _, ref := range t.chains[index] {
		fields = append(fields, ref.name)
	}
	return strings.Join(fields, string(fieldSeparator))
}

func (t *tree) refilter() {
	t.filter.matched = nil
	if !t.filtering() {
		return
	}
	t.filter.matched = map[int]int{}
	for index := range t.listed {
		if score, _, ok := fuzzyScore(t.filter.query, t.haystack(index)); ok {
			t.filter.matched[index] = score
		}
	}
}

func (t tree) startFilter() tree {
	if !t.filtering() {
		t.filter.anchor, t.filter.anchored = t.currentAnchor()
	}
	t.filter.typing = true
	return t
}

func (t tree) setQuery(query string) tree {
	t.filter.query = query
	t.refilter()
	t.rebuild()
	return t.placeCursor()
}

func (t tree) keepFilter() tree {
	if !t.filtering() {
		return t.clearFilter(false)
	}
	t.filter.typing = false
	return t
}

func (t tree) clearFilter(restore bool) tree {
	anchor, anchored := t.filter.anchor, t.filter.anchored
	t.filter = treeFilter{}
	t.rebuild()
	if restore && anchored {
		t.cursor = t.indexOfAnchor(anchor)
	}
	return t
}

func (t tree) placeCursor() tree {
	switch {
	case t.filtering():
		t.cursor = t.bestRow()
	case t.filter.anchored:
		t.cursor = t.indexOfAnchor(t.filter.anchor)
	}
	return t
}

func (t tree) bestRow() int {
	best, bestScore, found := 0, 0, false
	for index, row := range t.rows {
		if row.isFolder() {
			continue
		}
		if score := t.filter.matched[row.listed]; !found || score > bestScore {
			best, bestScore, found = index, score, true
		}
	}
	return best
}

func (t tree) currentAnchor() (rowAnchor, bool) {
	row, ok := t.current()
	switch {
	case !ok:
		return rowAnchor{}, false
	case row.isFolder():
		return rowAnchor{id: row.folder, folder: true}, true
	}
	return rowAnchor{id: t.listed[row.listed].Request.ID}, true
}

func (t tree) indexOfAnchor(anchor rowAnchor) int {
	for index, row := range t.rows {
		if anchor.folder && row.isFolder() && row.folder == anchor.id {
			return index
		}
		if !anchor.folder && !row.isFolder() && t.listed[row.listed].Request.ID == anchor.id {
			return index
		}
	}
	return max(0, min(t.cursor, len(t.rows)-1))
}

func (t tree) selectRequest(id string) tree {
	t = t.clearFilter(false)
	for index, item := range t.listed {
		if item.Request.ID != id {
			continue
		}
		for _, ref := range t.chains[index] {
			delete(t.collapsed, ref.id)
		}
		t.rebuild()
		t.cursor = t.indexOfID(id)
		return t
	}
	return t
}

func (t tree) filterBar(width int) (string, bool) {
	if !t.filtering() && !t.filter.typing {
		return "", false
	}
	line := queryInput{text: t.filter.query}.line(filterPrompt, t.filter.typing)
	if t.filtering() {
		line += dim.Render(fmt.Sprintf("  %d/%d", len(t.filter.matched), len(t.listed)))
	}
	return fit(line, width), true
}

func (t tree) emptyMessage() string {
	if t.filtering() {
		return "no matches"
	}
	return "no requests in this collection"
}

type filterInput struct {
	input queryInput
	done  bool
}

func newFilterInput(query string) filterInput {
	return filterInput{input: queryInput{text: query}}
}

func (f filterInput) update(msg tea.KeyMsg) (overlay, tea.Cmd) {
	switch msg.String() {
	case "enter":
		f.done = true
		return f, emit(treeStep(tree.keepFilter))
	case "esc":
		f.done = true
		return f, emit(treeStep(func(t tree) tree { return t.clearFilter(true) }))
	case "up":
		return f, emit(treeStep(func(t tree) tree { return t.move(-1) }))
	case "down":
		return f, emit(treeStep(func(t tree) tree { return t.move(1) }))
	case "backspace":
		if f.input.text == "" {
			f.done = true
			return f, emit(treeStep(func(t tree) tree { return t.clearFilter(true) }))
		}
	}
	return f.retype(msg)
}

func (f filterInput) retype(msg tea.KeyMsg) (overlay, tea.Cmd) {
	input, edited := f.input.edit(msg)
	if !edited {
		return f, nil
	}
	f.input = input
	return f, emit(treeStep(func(t tree) tree { return t.setQuery(input.text) }))
}

func (f filterInput) view(width, height int) string { return "" }

func (f filterInput) keys() string { return "type to filter  ↑/↓ move  enter keep  esc clear" }

func (f filterInput) closed() bool { return f.done }

func (a app) treeFilterKey(key string) (app, bool) {
	switch {
	case key == "/":
		a.tree = a.tree.startFilter()
		a.overlay = newFilterInput(a.tree.filter.query)
		return a, true
	case key == "esc" && a.tree.filtering():
		a.tree = a.tree.clearFilter(true)
		return a, true
	}
	return a, false
}
