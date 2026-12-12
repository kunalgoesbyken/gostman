package tui

import (
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
)

const wheelStep = 3

type gitRegion int

const (
	gitRegionNone gitRegion = iota
	gitRegionList
	gitRegionDiff
)

func shifted(offset, delta, page, total int) int {
	return max(0, min(offset+delta, max(0, total-page)))
}

func (t tree) scrollBy(delta, height int) tree {
	height = t.listHeight(height)
	t.top, t.detached = shifted(t.offset(height), delta, height, len(t.rows)), true
	return t
}

func (t tree) pick(line, height int) tree {
	line, height = line-t.barRows(), t.listHeight(height)
	index := t.offset(height) + line
	if line < 0 || line >= height || index >= len(t.rows) {
		return t
	}
	top := t.offset(height)
	if index == t.cursor {
		t = t.toggle()
	} else {
		t.cursor = index
	}
	t.top, t.detached = top, true
	return t
}

func (p requestPane) scrollBy(delta int) requestPane {
	if p.mode != modeReading {
		return p
	}
	rows := wrapRows(p.readRows(), p.size.width)
	p.scroll = shifted(p.scroll, delta, max(1, p.size.height), len(rows))
	return p
}

func (p responsePane) scrollBy(delta int) responsePane {
	if p.state != responseShown {
		return p
	}
	total := len(p.page(p.tab, p.size.width).rows)
	p.offsets[p.tab] = shifted(p.offsets[p.tab], delta, p.bodyHeight(p.size.height), total)
	return p
}

func (g gitPane) regionAt(x, y, width, height int) gitRegion {
	if g.problem != nil || !g.loaded {
		return gitRegionNone
	}
	line := y - gitHeaderLines
	body := gitBodyHeight(height, len(g.bottomRows(width, max(0, height-2))))
	if line < 0 || line >= body {
		return gitRegionNone
	}
	listWidth := gitListWidth(width)
	switch {
	case g.mode == gitModeBranches:
		return gitRegionList
	case width < gitNarrowWidth && line < gitStackedListHeight(body):
		return gitRegionList
	case width < gitNarrowWidth:
		return gitRegionDiff
	case x < listWidth:
		return gitRegionList
	case x >= listWidth+lipgloss.Width(gitSeparator):
		return gitRegionDiff
	}
	return gitRegionNone
}

func (g gitPane) scrollAt(x, y, delta, width, height int) (gitPane, tea.Cmd) {
	switch g.regionAt(x, y, width, height) {
	case gitRegionList:
		if g.mode == gitModeBranches {
			g.branchCursor = max(0, min(g.branchCursor+delta, len(g.branches)-1))
			return g, nil
		}
		return g.move(delta)
	case gitRegionDiff:
		return g.scrollDiffBy(delta), nil
	}
	return g, nil
}
