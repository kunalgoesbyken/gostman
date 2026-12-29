package tui

import (
	"fmt"
	"sync/atomic"
	"time"

	"github.com/charmbracelet/bubbles/cursor"
	"github.com/charmbracelet/bubbles/textinput"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/gitutil"
)

const (
	gitInputLimit = 1000
	gitMaxNote    = 3
	gitDiffDelay  = 80 * time.Millisecond
	gitUnchanged  = "."
)

type gitMode int

const (
	gitModeList gitMode = iota
	gitModeCommit
	gitModeConfirm
	gitModeBranches
	gitModeNewBranch
)

type gitRowKey struct {
	path   string
	staged bool
}

type gitRow struct {
	change gitutil.Change
	staged bool
}

func (r gitRow) key() gitRowKey { return gitRowKey{path: r.change.Path, staged: r.staged} }

type gitDiffView struct {
	key     gitRowKey
	lines   []string
	failure error
}

type gitNote struct {
	text   string
	failed bool
}

type gitMetrics struct{ diffHeight int }

type gitPane struct {
	root            string
	restricted      bool
	repo            gitutil.Repo
	problem         error
	loaded          bool
	status          gitutil.Status
	rows            []gitRow
	cursor          int
	diff            gitDiffView
	diffScroll      int
	statusSeq       int
	diffSeq         int
	latestDiff      *atomic.Int64
	branchSeq       int
	mode            gitMode
	input           textinput.Model
	pending         gitRow
	branches        []gitutil.Branch
	branchCursor    int
	branchesLoading bool
	busy            string
	note            gitNote
	metrics         *gitMetrics
}

func newGitPane(root string, restricted bool) gitPane {
	input := textinput.New()
	input.CharLimit = gitInputLimit
	_ = input.Cursor.SetMode(cursor.CursorStatic)
	return gitPane{root: root, restricted: restricted, latestDiff: &atomic.Int64{}, input: input, metrics: &gitMetrics{}}
}

func (g gitPane) init() tea.Cmd { return gitOpenCmd(g.root, g.restricted) }

func (g gitPane) update(msg tea.Msg) (gitPane, tea.Cmd) {
	switch msg := msg.(type) {
	case gitOpenedMsg:
		return g.opened(msg)
	case gitStatusMsg:
		return g.statusLoaded(msg)
	case gitDiffMsg:
		return g.diffLoaded(msg)
	case gitBranchesMsg:
		return g.branchesLoaded(msg), nil
	case gitOpMsg:
		return g.opFinished(msg)
	case tea.KeyMsg:
		return g.handleKey(msg)
	}
	return g, nil
}

func (g gitPane) capturing() bool {
	switch g.mode {
	case gitModeCommit, gitModeConfirm, gitModeNewBranch:
		return true
	}
	return false
}

func (g gitPane) summary() string {
	if g.problem != nil {
		return gitProblemTitle(g.problem)
	}
	if !g.loaded {
		return "git loading"
	}
	return fmt.Sprintf("%s ↑%d ↓%d · %s", gitBranchLabel(g.status), g.status.Ahead, g.status.Behind, gitCountLabel(len(g.status.Changes)))
}

func (g gitPane) keys() string {
	switch {
	case g.problem != nil:
		return "r retry"
	case g.mode == gitModeCommit:
		return "enter commit · esc cancel"
	case g.mode == gitModeConfirm:
		return "y discard · n/esc cancel"
	case g.mode == gitModeBranches:
		return "j/k move · enter switch · n new branch · esc back"
	case g.mode == gitModeNewBranch:
		return "enter create · esc cancel"
	}
	if g.restricted {
		return "j/k move · b branches · r refresh · ctrl+d/u scroll · --trust (git writes) to stage, commit and sync"
	}
	return "j/k move · space stage · a all · d discard · c commit · f fetch · p pull · P push · b branches · r refresh · ctrl+d/u scroll"
}

func gitCountLabel(count int) string {
	switch count {
	case 0:
		return "clean"
	case 1:
		return "1 change"
	}
	return fmt.Sprintf("%d changes", count)
}

func gitBranchLabel(status gitutil.Status) string {
	if status.Detached {
		return "detached HEAD"
	}
	return inline(status.Branch)
}
