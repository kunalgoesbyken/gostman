package tui

import (
	"fmt"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	indentStep = 2
	maxIndent  = 12
)

type treeRow struct {
	folder string
	name   string
	depth  int
	listed int
}

type folderRef struct {
	id   string
	name string
}

func (r treeRow) isFolder() bool { return r.listed < 0 }

type tree struct {
	listed    []runner.Listed
	chains    [][]folderRef
	collapsed map[string]bool
	rows      []treeRow
	cursor    int
	filter    treeFilter
	top       int
	detached  bool
	editable  bool
}

func folderChains(listed []runner.Listed, folders []runner.Folder) [][]folderRef {
	byID := make(map[string]runner.Folder, len(folders))
	for _, folder := range folders {
		byID[folder.ID] = folder
	}
	chains := make([][]folderRef, len(listed))
	for index, item := range listed {
		seen := map[string]bool{}
		for id := item.Request.FolderID; id != "" && !seen[id]; {
			folder, found := byID[id]
			if !found {
				break
			}
			seen[id] = true
			chains[index] = append([]folderRef{{id: folder.ID, name: folder.Name}}, chains[index]...)
			id = folder.ParentID
		}
	}
	return chains
}

func newTree(listed []runner.Listed, folders []runner.Folder) tree {
	t := tree{listed: listed, chains: folderChains(listed, folders), collapsed: map[string]bool{}}
	t.rebuild()
	t.cursor = t.firstRequest()
	return t
}

func (t tree) firstRequest() int {
	for index, row := range t.rows {
		if !row.isFolder() {
			return index
		}
	}
	return 0
}

func (t tree) withListed(listed []runner.Listed, folders []runner.Folder) tree {
	selected, hadSelection := t.selectedID()
	t.detached = false
	t.listed = listed
	t.chains = folderChains(listed, folders)
	t.refilter()
	t.rebuild()
	if hadSelection {
		t.cursor = t.indexOfID(selected)
	}
	return t
}

func (t *tree) rebuild() {
	t.rows = t.rows[:0]
	seen := map[string]bool{}
	for index := range t.listed {
		if !t.visible(index) {
			continue
		}
		hidden := false
		depth := 0
		for _, ref := range t.chains[index] {
			if !seen[ref.id] && !hidden {
				seen[ref.id] = true
				t.rows = append(t.rows, treeRow{folder: ref.id, name: ref.name, depth: depth, listed: -1})
			}
			if t.isCollapsed(ref.id) {
				hidden = true
			}
			depth++
		}
		if !hidden {
			t.rows = append(t.rows, treeRow{depth: depth, listed: index})
		}
	}
	t.cursor = max(0, min(t.cursor, len(t.rows)-1))
}

func (t tree) selectedID() (string, bool) {
	row, ok := t.current()
	if !ok || row.isFolder() {
		return "", false
	}
	return t.listed[row.listed].Request.ID, true
}

func (t tree) indexOfID(id string) int {
	for index, row := range t.rows {
		if !row.isFolder() && t.listed[row.listed].Request.ID == id {
			return index
		}
	}
	return max(0, min(t.cursor, len(t.rows)-1))
}

func (t tree) selectID(id string) tree {
	for index, row := range t.rows {
		if !row.isFolder() && t.listed[row.listed].Request.ID == id {
			t.cursor = index
		}
	}
	return t
}

func (t tree) current() (treeRow, bool) {
	if t.cursor < 0 || t.cursor >= len(t.rows) {
		return treeRow{}, false
	}
	return t.rows[t.cursor], true
}

func (t tree) selected() (runner.Listed, bool) {
	row, ok := t.current()
	if !ok || row.isFolder() {
		return runner.Listed{}, false
	}
	return t.listed[row.listed], true
}

func (t tree) toggle() tree {
	row, ok := t.current()
	if !ok || !row.isFolder() || t.filtering() {
		return t
	}
	t.collapsed[row.folder] = !t.collapsed[row.folder]
	t.detached = false
	t.rebuild()
	return t
}

func (t tree) setCollapsed(collapsed bool) tree {
	row, ok := t.current()
	if !ok || !row.isFolder() || t.collapsed[row.folder] == collapsed {
		return t
	}
	return t.toggle()
}

func (t tree) move(delta int) tree {
	t.cursor = max(0, min(t.cursor+delta, len(t.rows)-1))
	return t
}

func (t tree) update(msg tea.KeyMsg, height int) tree {
	height = t.listHeight(height)
	t.detached = false
	switch msg.String() {
	case "up", "k":
		t = t.move(-1)
	case "down", "j":
		t = t.move(1)
	case "pgup":
		t = t.move(-max(1, height-1))
	case "pgdown":
		t = t.move(max(1, height-1))
	case "home", "g":
		t.cursor = 0
	case "end", "G":
		t.cursor = max(0, len(t.rows)-1)
	case "left", "h":
		t = t.setCollapsed(true)
	case "right", "l":
		t = t.setCollapsed(false)
	case " ":
		t = t.toggle()
	}
	return t
}

func (t tree) barRows() int {
	if t.filtering() || t.filter.typing {
		return 1
	}
	return 0
}

func (t tree) listHeight(height int) int {
	return max(1, height-t.barRows())
}

func (t tree) view(width, height int, focused bool) string {
	list := t.list(width, t.listHeight(height), focused)
	if t.barRows() == 0 {
		return list
	}
	return t.filterBar(width) + "\n" + list
}

func (t tree) list(width, height int, focused bool) string {
	if len(t.rows) == 0 {
		return block(wrapRows([]string{dim.Render(t.emptyMessage())}, width), width, height)
	}
	offset := t.offset(height)
	rows := make([]string, 0, height)
	for index := offset; index < min(len(t.rows), offset+height); index++ {
		rows = append(rows, t.render(index, width, focused))
	}
	return block(rows, width, height)
}

func (t tree) render(index, width int, focused bool) string {
	row := t.rows[index]
	indent := strings.Repeat(" ", min(row.depth*indentStep, maxIndent))
	line := indent + t.label(row)
	if index == t.cursor {
		if focused {
			return cursorBusy.Render(pad(clean(line), width))
		}
		return cursorIdle.Render(pad(clean(line), width))
	}
	return fit(line, width)
}

func (t tree) label(row treeRow) string {
	if row.isFolder() {
		marker := "▾ "
		if t.isCollapsed(row.folder) {
			marker = "▸ "
		}
		return bold.Render(marker + clean(row.name))
	}
	request := t.listed[row.listed].Request
	method := clean(request.Method)
	return methodStyle(method).Render(padMethod(method)) + " " + clean(request.Name)
}

func padMethod(method string) string {
	return fmt.Sprintf("%-7.7s", method)
}

func (t tree) offset(height int) int {
	if t.detached {
		return max(0, min(t.top, len(t.rows)-height))
	}
	return scrollOffset(t.cursor, height, len(t.rows))
}

func scrollOffset(cursor, height, total int) int {
	if height <= 0 {
		return 0
	}
	return max(0, min(cursor-height+1, total-height))
}
