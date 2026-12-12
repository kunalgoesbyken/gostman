package tui

import (
	"errors"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/gitutil"
)

type gitOpenedMsg struct {
	repo gitutil.Repo
	err  error
}

type gitStatusMsg struct {
	seq    int
	status gitutil.Status
	err    error
}

type gitDiffMsg struct {
	seq  int
	key  gitRowKey
	diff gitutil.Diff
	err  error
}

type gitBranchesMsg struct {
	seq      int
	branches []gitutil.Branch
	err      error
}

type gitOpMsg struct {
	done   string
	output string
	leave  bool
	err    error
}

type gitOp struct {
	busy  string
	done  string
	leave bool
	run   func(gitutil.Repo) (string, error)
}

func gitOpenCmd(root string) tea.Cmd {
	return func() tea.Msg {
		repo, err := gitutil.Open(root, false)
		return gitOpenedMsg{repo: repo, err: err}
	}
}

func gitStatusCmd(repo gitutil.Repo, seq int) tea.Cmd {
	return func() tea.Msg {
		status, err := repo.Status()
		return gitStatusMsg{seq: seq, status: status, err: err}
	}
}

func gitDiffCmd(repo gitutil.Repo, seq int, row gitRow) tea.Cmd {
	return func() tea.Msg {
		diff, err := repo.Diff(row.change.Path, row.staged, row.change.Untracked)
		return gitDiffMsg{seq: seq, key: row.key(), diff: diff, err: err}
	}
}

func gitBranchesCmd(repo gitutil.Repo, seq int) tea.Cmd {
	return func() tea.Msg {
		branches, err := repo.Branches()
		return gitBranchesMsg{seq: seq, branches: branches, err: err}
	}
}

func gitOpCmd(repo gitutil.Repo, op gitOp) tea.Cmd {
	return func() tea.Msg {
		output, err := op.run(repo)
		return gitOpMsg{done: op.done, output: output, leave: op.leave, err: err}
	}
}

func gitQuiet(run func(gitutil.Repo) error) func(gitutil.Repo) (string, error) {
	return func(repo gitutil.Repo) (string, error) { return "", run(repo) }
}

func gitProblemTitle(err error) string {
	if errors.Is(err, gitutil.ErrNotInstalled) {
		return "git is not installed"
	}
	return "not a git repository"
}

func (g gitPane) reload() (gitPane, tea.Cmd) {
	g.statusSeq++
	return g, gitStatusCmd(g.repo, g.statusSeq)
}

func (g gitPane) opened(msg gitOpenedMsg) (gitPane, tea.Cmd) {
	if msg.err != nil {
		g.problem = msg.err
		g.loaded = false
		return g, nil
	}
	g.problem = nil
	g.repo = msg.repo
	return g.reload()
}

func (g gitPane) statusLoaded(msg gitStatusMsg) (gitPane, tea.Cmd) {
	if msg.seq != g.statusSeq {
		return g, nil
	}
	if msg.err != nil {
		g.note = gitNote{text: msg.err.Error(), failed: true}
		return g, nil
	}
	previous := g.selectedKey()
	g.status = msg.status
	g.loaded = true
	g.rows = gitRowsOf(msg.status.Changes)
	g.cursor = gitCursorAfter(g.rows, previous, g.cursor)
	return g.requestDiff()
}

func (g gitPane) diffLoaded(msg gitDiffMsg) (gitPane, tea.Cmd) {
	if msg.seq != g.diffSeq {
		return g, nil
	}
	g.diff.loading = false
	g.diff.failure = msg.err
	g.diff.lines = gitDiffLines(msg.diff)
	return g, nil
}

func (g gitPane) branchesLoaded(msg gitBranchesMsg) gitPane {
	if msg.seq != g.branchSeq {
		return g
	}
	g.branchesLoading = false
	if msg.err != nil {
		g.note = gitNote{text: msg.err.Error(), failed: true}
		return g
	}
	g.branches = msg.branches
	g.branchCursor = gitCurrentBranchIndex(msg.branches)
	return g
}

func (g gitPane) opFinished(msg gitOpMsg) (gitPane, tea.Cmd) {
	g.busy = ""
	if msg.err != nil {
		g.note = gitNote{text: gitErrorText(msg.err), failed: true}
	} else {
		g.note = gitNote{text: gitSuccessText(msg)}
		if msg.leave {
			g = g.endInput(gitModeList)
		}
	}
	return g.reload()
}

func gitErrorText(err error) string {
	kept := []string{}
	for _, line := range strings.Split(clean(err.Error()), "\n") {
		if !strings.HasPrefix(strings.TrimSpace(line), "hint:") {
			kept = append(kept, line)
		}
	}
	return strings.Join(kept, "\n")
}

func gitSuccessText(msg gitOpMsg) string {
	if output := gitFlat(msg.output); output != "" {
		return msg.done + ": " + output
	}
	return msg.done
}

func (g gitPane) startOp(op gitOp) (gitPane, tea.Cmd) {
	if g.busy != "" {
		g.note = gitNote{text: "still " + g.busy, failed: true}
		return g, nil
	}
	g.busy = op.busy
	return g, gitOpCmd(g.repo, op)
}

func (g gitPane) requestDiff() (gitPane, tea.Cmd) {
	row, found := g.selectedRow()
	g.diffSeq++
	if !found {
		g.diff = gitDiffView{}
		g.diffScroll = 0
		return g, nil
	}
	if row.key() != g.diff.key {
		g.diffScroll = 0
		g.diff.lines = nil
	}
	g.diff.key = row.key()
	g.diff.loading = true
	return g, gitDiffCmd(g.repo, g.diffSeq, row)
}

func (g gitPane) selectedRow() (gitRow, bool) {
	if g.cursor < 0 || g.cursor >= len(g.rows) {
		return gitRow{}, false
	}
	return g.rows[g.cursor], true
}

func (g gitPane) selectedKey() gitRowKey {
	row, found := g.selectedRow()
	if !found {
		return gitRowKey{}
	}
	return row.key()
}

func gitRowsOf(changes []gitutil.Change) []gitRow {
	staged := []gitRow{}
	unstaged := []gitRow{}
	for _, change := range changes {
		if gitIsStaged(change) {
			staged = append(staged, gitRow{change: change, staged: true})
		}
		if gitIsUnstaged(change) {
			unstaged = append(unstaged, gitRow{change: change})
		}
	}
	return append(staged, unstaged...)
}

func gitIsStaged(change gitutil.Change) bool {
	return !change.Conflict && !change.Untracked && change.Index != gitUnchanged
}

func gitIsUnstaged(change gitutil.Change) bool {
	return change.Conflict || change.Untracked || change.Worktree != gitUnchanged
}

func gitCursorAfter(rows []gitRow, previous gitRowKey, cursor int) int {
	for i, row := range rows {
		if row.key() == previous {
			return i
		}
	}
	return max(0, min(cursor, len(rows)-1))
}

func gitCurrentBranchIndex(branches []gitutil.Branch) int {
	for i, branch := range branches {
		if branch.Current {
			return i
		}
	}
	return 0
}

func gitDiffLines(diff gitutil.Diff) []string {
	if diff.Binary {
		return []string{"binary file, no text diff"}
	}
	if strings.TrimSpace(diff.Text) == "" && diff.Review != nil {
		return gitReviewLines(diff.Review)
	}
	if strings.TrimSpace(diff.Text) == "" {
		return []string{"no textual changes"}
	}
	rows := lines(diff.Text)
	for i, row := range rows {
		rows[i] = strings.ReplaceAll(row, "\t", gitTab)
	}
	return rows
}
