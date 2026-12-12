package tui

import (
	"errors"
	"fmt"
	"strings"

	"github.com/charmbracelet/lipgloss"
	"github.com/kunalgoesbyken/gostman/gitutil"
)

const (
	gitNarrowWidth = 50
	gitListMin     = 20
	gitListMax     = 40
	gitSeparator   = " │ "
	gitHeaderLines = 1
)

func gitViewport(rows []string, cursorLine, height int) []string {
	return window(rows, cursorLine-height/2, height)
}

func (g gitPane) view(width, height int) string {
	width, height = max(0, width), max(0, height)
	return block(g.frameRows(width, height), width, height)
}

func (g gitPane) frameRows(width, height int) []string {
	if g.problem != nil {
		return g.problemRows(width)
	}
	if !g.loaded {
		return append([]string{dim.Render("loading git status…")}, g.noteRows(width)...)
	}
	bottom := g.bottomRows(width, max(0, height-2))
	rows := []string{g.headerRow()}
	rows = append(rows, g.bodyRows(width, gitBodyHeight(height, len(bottom)))...)
	return append(rows, bottom...)
}

func gitBodyHeight(height, bottomRows int) int {
	return max(0, height-gitHeaderLines-bottomRows)
}

func gitListWidth(width int) int {
	return max(gitListMin, min(gitListMax, width/3))
}

func gitStackedListHeight(height int) int {
	return (height + 1) / 2
}

func (g gitPane) headerRow() string {
	parts := []string{accent.Render(gitBranchLabel(g.status))}
	if g.status.Upstream == "" {
		parts = append(parts, dim.Render("no upstream"))
	} else {
		parts = append(parts, dim.Render("→ "+inline(g.status.Upstream)), fmt.Sprintf("↑%d ↓%d", g.status.Ahead, g.status.Behind))
	}
	if g.status.Merging {
		parts = append(parts, warn.Render("MERGING"))
	}
	return strings.Join(parts, "  ")
}

func (g gitPane) problemRows(width int) []string {
	hint := "run git init in " + inline(g.root) + ", then press r"
	if errors.Is(g.problem, gitutil.ErrNotInstalled) {
		hint = "install git, then press r"
	}
	rows := []string{bold.Render(gitProblemTitle(g.problem)), dim.Render(hint), ""}
	for _, row := range wrap(flat(g.problem.Error()), width, gitMaxNote) {
		rows = append(rows, dim.Render(row))
	}
	return rows
}

func (g gitPane) bottomRows(width, budget int) []string {
	prompt := g.promptRows(width)
	note := g.noteRows(width)
	if len(note) == 0 {
		note = []string{""}
	}
	room := max(0, budget-len(prompt))
	return append(note[:min(len(note), room)], prompt[:min(len(prompt), budget)]...)
}

func (g gitPane) noteRows(width int) []string {
	if g.busy != "" {
		return []string{dim.Render(g.busy + "…")}
	}
	style := good
	if g.note.failed {
		style = bad
	}
	return styled(wrap(flat(g.note.text), width, gitMaxNote), style)
}

func (g gitPane) promptRows(width int) []string {
	switch g.mode {
	case gitModeCommit, gitModeNewBranch:
		input := g.input
		input.Width = max(1, width-lipgloss.Width(input.Prompt)-1)
		return []string{input.View()}
	case gitModeConfirm:
		return []string{warn.Render(g.confirmText())}
	}
	return nil
}

func (g gitPane) confirmText() string {
	path := inline(g.pending.change.Path)
	if g.pending.change.Untracked {
		return "delete untracked file " + path + "? (y/n)"
	}
	return "discard changes to " + path + "? this cannot be undone (y/n)"
}

func (g gitPane) bodyRows(width, height int) []string {
	if g.mode == gitModeBranches || g.mode == gitModeNewBranch {
		branchRows, cursorLine := g.branchLines(width)
		return padded(gitViewport(branchRows, cursorLine, height), width, height)
	}
	if width < gitNarrowWidth {
		listRows, cursorLine := g.listLines(width)
		return g.stackedRows(listRows, cursorLine, width, height)
	}
	listWidth := gitListWidth(width)
	listRows, cursorLine := g.listLines(listWidth)
	return g.sideBySideRows(listRows, cursorLine, listWidth, width, height)
}

func (g gitPane) stackedRows(listRows []string, cursorLine, width, height int) []string {
	listHeight := gitStackedListHeight(height)
	diffHeight := height - listHeight
	g.metrics.diffHeight = diffHeight
	rows := padded(gitViewport(listRows, cursorLine, listHeight), width, listHeight)
	return append(rows, padded(g.diffRows(width, diffHeight), width, diffHeight)...)
}

func (g gitPane) sideBySideRows(listRows []string, cursorLine, listWidth, width, height int) []string {
	diffWidth := width - listWidth - lipgloss.Width(gitSeparator)
	g.metrics.diffHeight = height
	left := padded(gitViewport(listRows, cursorLine, height), listWidth, height)
	right := padded(g.diffRows(diffWidth, height), diffWidth, height)
	rows := make([]string, height)
	for i := range rows {
		rows[i] = left[i] + dim.Render(gitSeparator) + right[i]
	}
	return rows
}

func (g gitPane) listLines(width int) ([]string, int) {
	if len(g.rows) == 0 {
		return []string{dim.Render("no changes"), dim.Render("working tree is clean")}, 0
	}
	stagedCount := 0
	for _, row := range g.rows {
		if row.staged {
			stagedCount++
		}
	}
	rows := []string{}
	cursorLine := 0
	for i, row := range g.rows {
		if i == 0 || row.staged != g.rows[i-1].staged {
			rows = append(rows, gitSectionTitle(row.staged, stagedCount, len(g.rows)-stagedCount))
		}
		if i == g.cursor {
			cursorLine = len(rows)
		}
		rows = append(rows, gitRowLine(row, i == g.cursor, width))
	}
	return rows, cursorLine
}

func gitSectionTitle(staged bool, stagedCount, unstagedCount int) string {
	if staged {
		return bold.Render(fmt.Sprintf("Staged (%d)", stagedCount))
	}
	return bold.Render(fmt.Sprintf("Changes (%d)", unstagedCount))
}

func gitLetter(row gitRow) string {
	switch {
	case row.change.Conflict:
		return "U"
	case row.staged:
		return row.change.Index
	}
	return row.change.Worktree
}

func gitRowPath(row gitRow) string {
	path := inline(row.change.Path)
	if row.staged && row.change.OrigPath != "" {
		return inline(row.change.OrigPath) + " → " + path
	}
	return path
}

func gitLetterStyle(letter string) lipgloss.Style {
	switch letter {
	case "A", "?":
		return good
	case "M":
		return warn
	case "D", "U":
		return bad
	case "R", "C":
		return accent
	}
	return dim
}

func gitRowLine(row gitRow, isCursor bool, width int) string {
	letter := gitLetter(row)
	path := gitRowPath(row)
	if isCursor {
		return cursorBusy.Render(pad(letter+" "+path, width))
	}
	return gitLetterStyle(letter).Render(letter) + " " + path
}

func (g gitPane) diffRows(width, height int) []string {
	if g.diff.failure != nil {
		return styled(wrap(flat(g.diff.failure.Error()), width, height), bad)
	}
	if len(g.rows) == 0 {
		return nil
	}
	if len(g.diff.lines) == 0 {
		return []string{dim.Render("loading diff…")}
	}
	visible := window(g.diff.lines, g.diffScroll, height)
	rows := make([]string, len(visible))
	for i, line := range visible {
		rows[i] = gitDiffLine(fit(line, width))
	}
	return rows
}

func gitDiffLine(line string) string {
	switch {
	case strings.HasPrefix(line, "+"):
		return good.Render(line)
	case strings.HasPrefix(line, "-"):
		return bad.Render(line)
	case strings.HasPrefix(line, "@@"):
		return accent.Render(line)
	}
	return line
}

func (g gitPane) branchLines(width int) ([]string, int) {
	rows := []string{bold.Render("Branches")}
	if g.branchesLoading {
		return append(rows, dim.Render("loading branches…")), 0
	}
	if len(g.branches) == 0 {
		return append(rows, dim.Render("no branches")), 0
	}
	for i, branch := range g.branches {
		rows = append(rows, gitBranchLine(branch, i == g.branchCursor, width))
	}
	return rows, g.branchCursor + 1
}

func gitBranchLine(branch gitutil.Branch, isCursor bool, width int) string {
	marker := "  "
	if branch.Current {
		marker = "* "
	}
	name := marker + inline(branch.Name)
	subject := inline(branch.Subject)
	if isCursor {
		return cursorBusy.Render(pad(name+"  "+subject, width))
	}
	if branch.Remote {
		return dim.Render(name + "  " + subject)
	}
	return name + "  " + dim.Render(subject)
}
