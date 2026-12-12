package tui

import (
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/x/ansi"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	folderSeparator = "/"
	indentStep      = 2
	maxIndent       = 12
)

type treeRow struct {
	folder string
	depth  int
	listed int
}

func (r treeRow) isFolder() bool { return r.listed < 0 }

type tree struct {
	listed    []runner.Listed
	collapsed map[string]bool
	rows      []treeRow
	cursor    int
	offset    int
}

func newTree(listed []runner.Listed) tree {
	t := tree{listed: listed, collapsed: map[string]bool{}}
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

func (t tree) withListed(listed []runner.Listed) tree {
	selected, hadSelection := t.selectedID()
	t.listed = listed
	t.rebuild()
	if hadSelection {
		t.cursor = t.indexOfID(selected)
	}
	return t
}

func (t *tree) rebuild() {
	t.rows = t.rows[:0]
	seen := map[string]bool{}
	for index, item := range t.listed {
		hidden := false
		depth := 0
		path := ""
		for _, name := range folderNames(item.Folder) {
			if path != "" {
				path += folderSeparator
			}
			path += name
			if !seen[path] && !hidden {
				seen[path] = true
				t.rows = append(t.rows, treeRow{folder: path, depth: depth, listed: -1})
			}
			if t.collapsed[path] {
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

func folderNames(path string) []string {
	if path == "" {
		return nil
	}
	return strings.Split(path, folderSeparator)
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
	if !ok || !row.isFolder() {
		return t
	}
	t.collapsed[row.folder] = !t.collapsed[row.folder]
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

func (t tree) Update(msg tea.KeyMsg, height int) tree {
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

func (t tree) View(width, height int) string {
	if len(t.rows) == 0 {
		return block([]string{dim.Render("no requests in this collection")}, width, height)
	}
	offset := scrollOffset(t.cursor, t.offset, height, len(t.rows))
	rows := make([]string, 0, height)
	for index := offset; index < min(len(t.rows), offset+height); index++ {
		rows = append(rows, t.render(index, width))
	}
	return block(rows, width, height)
}

func (t tree) render(index, width int) string {
	row := t.rows[index]
	indent := strings.Repeat(" ", min(row.depth*indentStep, maxIndent))
	line := indent + t.label(row)
	if index == t.cursor {
		return selected.Render(fit(clean(ansi.Strip(line)), width))
	}
	return fit(line, width)
}

func (t tree) label(row treeRow) string {
	if row.isFolder() {
		marker := "▾ "
		if t.collapsed[row.folder] {
			marker = "▸ "
		}
		name := row.folder[strings.LastIndex(row.folder, folderSeparator)+1:]
		return bold.Render(marker + clean(name))
	}
	request := t.listed[row.listed].Request
	method := clean(request.Method)
	return methodStyle(method).Render(padMethod(method)) + " " + clean(request.Name)
}

func padMethod(method string) string {
	const width = 7
	if len(method) >= width {
		return method[:width]
	}
	return method + strings.Repeat(" ", width-len(method))
}

func scrollOffset(cursor, offset, height, total int) int {
	if height <= 0 {
		return 0
	}
	if cursor < offset {
		offset = cursor
	}
	if cursor >= offset+height {
		offset = cursor - height + 1
	}
	return max(0, min(offset, max(0, total-height)))
}
