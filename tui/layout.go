package tui

import "github.com/charmbracelet/lipgloss"

const (
	brandLabel       = "gostman"
	collectionsLabel = " 1 Collections "
	gitLabel         = " 2 Git "
	headerLines      = 1
)

type rect struct{ x, y, w, h int }

func (r rect) contains(x, y int) bool {
	return x >= r.x && x < r.x+r.w && y >= r.y && y < r.y+r.h
}

func (r rect) inner() rect {
	edge := borderSize / 2
	return rect{r.x + edge, r.y + edge, max(1, r.w-borderSize), max(1, r.h-borderSize)}
}

type layout struct {
	collectionsTab rect
	gitTab         rect
	body           rect
	panes          [focusCount]rect
}

func (l layout) paneAt(x, y int) (focus, bool) {
	for owner, area := range l.panes {
		if area.contains(x, y) {
			return focus(owner), true
		}
	}
	return focusTree, false
}

func (a app) layout() layout {
	body := rect{x: 0, y: headerLines, w: a.width, h: a.bodyHeight()}
	treeWidth := min(max(minTreeWidth, a.width*treeShare/treeShareOf), max(1, a.width/2))
	rightWidth := max(1, a.width-treeWidth)
	requestHeight := max(3, body.h*requestShare/requestShareOf)
	responseHeight := max(3, body.h-requestHeight)
	collectionsTab := rect{x: lipgloss.Width(brandLabel) + 1, y: 0, w: lipgloss.Width(collectionsLabel), h: headerLines}
	gitTab := rect{x: collectionsTab.x + collectionsTab.w, y: 0, w: lipgloss.Width(gitLabel), h: headerLines}
	var panes [focusCount]rect
	panes[focusTree] = rect{x: 0, y: body.y, w: treeWidth, h: body.h}
	panes[focusRequest] = rect{x: treeWidth, y: body.y, w: rightWidth, h: requestHeight}
	panes[focusResponse] = rect{x: treeWidth, y: body.y + requestHeight, w: rightWidth, h: responseHeight}
	return layout{collectionsTab: collectionsTab, gitTab: gitTab, body: body, panes: panes}
}
