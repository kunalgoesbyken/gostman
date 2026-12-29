package tui

import (
	"errors"
	"fmt"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/gitutil"
)

type gitKey struct {
	writes bool
	run    func(gitPane) (gitPane, tea.Cmd)
}

func gitMoving(delta int) func(gitPane) (gitPane, tea.Cmd) {
	return func(g gitPane) (gitPane, tea.Cmd) { return g.move(delta) }
}

func gitScrolling(direction, divisor int) func(gitPane) (gitPane, tea.Cmd) {
	return func(g gitPane) (gitPane, tea.Cmd) { return g.scrollDiff(direction, divisor), nil }
}

func gitSyncing(op gitOp) func(gitPane) (gitPane, tea.Cmd) {
	return func(g gitPane) (gitPane, tea.Cmd) { return g.startOp(op) }
}

func gitStepping(delta int) func(gitPane) (gitPane, tea.Cmd) {
	return func(g gitPane) (gitPane, tea.Cmd) { return g.stepBranch(delta), nil }
}

var gitListKeys = map[string]gitKey{
	"j":      {run: gitMoving(1)},
	"down":   {run: gitMoving(1)},
	"k":      {run: gitMoving(-1)},
	"up":     {run: gitMoving(-1)},
	" ":      {writes: true, run: gitPane.toggleStage},
	"a":      {writes: true, run: gitSyncing(gitOp{busy: "staging all", done: "staged all changes", run: gitQuiet(gitutil.Repo.StageAll)})},
	"d":      {writes: true, run: func(g gitPane) (gitPane, tea.Cmd) { return g.askDiscard(), nil }},
	"c":      {writes: true, run: func(g gitPane) (gitPane, tea.Cmd) { return g.beginInput(gitModeCommit, gitCommitPrompt), nil }},
	"f":      {writes: true, run: gitSyncing(gitOp{busy: "fetching", done: "fetched", run: gitutil.Repo.Fetch})},
	"p":      {writes: true, run: gitSyncing(gitOp{busy: "pulling", done: "pulled", run: gitPull})},
	"P":      {writes: true, run: gitSyncing(gitOp{busy: "pushing", done: "pushed", run: gitutil.Repo.Push})},
	"b":      {run: gitPane.openBranches},
	"r":      {run: gitPane.reload},
	"ctrl+d": {run: gitScrolling(1, 2)},
	"ctrl+u": {run: gitScrolling(-1, 2)},
	"pgdown": {run: gitScrolling(1, 1)},
	"pgup":   {run: gitScrolling(-1, 1)},
}

var gitBranchKeys = map[string]gitKey{
	"esc":   {run: func(g gitPane) (gitPane, tea.Cmd) { g.mode = gitModeList; return g, nil }},
	"j":     {run: gitStepping(1)},
	"down":  {run: gitStepping(1)},
	"k":     {run: gitStepping(-1)},
	"up":    {run: gitStepping(-1)},
	"n":     {writes: true, run: func(g gitPane) (gitPane, tea.Cmd) { return g.beginInput(gitModeNewBranch, gitBranchPrompt), nil }},
	"enter": {writes: true, run: gitPane.switchBranch},
}

const (
	gitCommitPrompt = "commit: "
	gitBranchPrompt = "new branch: "
)

func (g gitPane) handleKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	g.note = gitNote{}
	if g.problem != nil || !g.loaded {
		return g.retryKey(msg)
	}
	switch g.mode {
	case gitModeCommit:
		return g.commitKey(msg)
	case gitModeConfirm:
		return g.confirmKey(msg)
	case gitModeBranches:
		return g.branchKey(msg)
	case gitModeNewBranch:
		return g.newBranchKey(msg)
	}
	return g.listKey(msg)
}

func (g gitPane) retryKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	if msg.String() == "r" {
		return g, gitOpenCmd(g.root, g.restricted)
	}
	return g, nil
}

func (g gitPane) listKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	return g.press(gitListKeys, msg.String())
}

func (g gitPane) press(keys map[string]gitKey, name string) (gitPane, tea.Cmd) {
	pressed, found := keys[name]
	switch {
	case !found:
		return g, nil
	case pressed.writes && g.restricted:
		g.note = gitNote{text: gitReadOnlyText, failed: true}
		return g, nil
	}
	return pressed.run(g)
}

func (g gitPane) move(delta int) (gitPane, tea.Cmd) {
	next := max(0, min(g.cursor+delta, len(g.rows)-1))
	if len(g.rows) == 0 || next == g.cursor {
		return g, nil
	}
	g.cursor = next
	return g.requestDiff()
}

func (g gitPane) scrollDiff(direction, divisor int) gitPane {
	height := max(1, g.metrics.diffHeight)
	return g.scrollDiffBy(max(1, height/divisor) * direction)
}

func (g gitPane) scrollDiffBy(step int) gitPane {
	height := max(1, g.metrics.diffHeight)
	limit := max(0, len(g.diff.lines)-height)
	g.diffScroll = max(0, min(g.diffScroll+step, limit))
	return g
}

func (g gitPane) toggleStage() (gitPane, tea.Cmd) {
	row, found := g.selectedRow()
	if !found {
		return g, nil
	}
	path := inline(row.change.Path)
	if row.staged {
		files := gitUnstageFiles(row.change)
		return g.startOp(gitOp{busy: "unstaging", done: "unstaged " + path, run: gitQuiet(func(repo gitutil.Repo) error { return repo.Unstage(files) })})
	}
	files := []string{row.change.Path}
	conflict := row.change.Conflict
	return g.startOp(gitOp{busy: "staging", done: "staged " + path, run: gitQuiet(func(repo gitutil.Repo) error {
		if conflict && repo.HasConflictMarkers(files[0]) {
			return fmt.Errorf("resolve the conflict markers in %s before staging it", path)
		}
		return repo.Stage(files)
	})})
}

func gitUnstageFiles(change gitutil.Change) []string {
	if change.OrigPath == "" {
		return []string{change.Path}
	}
	return []string{change.Path, change.OrigPath}
}

func gitPull(repo gitutil.Repo) (string, error) {
	output, err := repo.Pull()
	if err != nil {
		return output, err
	}
	if status, statusErr := repo.Status(); statusErr == nil && status.Merging {
		return output, errors.New("a merge is in progress, resolve the conflicts in your editor, stage the files, then commit")
	}
	return output, nil
}

func (g gitPane) askDiscard() gitPane {
	row, found := g.selectedRow()
	if !found {
		return g
	}
	if row.staged {
		g.note = gitNote{text: "unstage this change first, discard only works on unstaged changes", failed: true}
		return g
	}
	g.pending = row
	g.mode = gitModeConfirm
	return g
}

func (g gitPane) confirmKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	switch msg.String() {
	case "y":
		g.mode = gitModeList
		return g.discard(g.pending)
	case "n", "esc":
		g.mode = gitModeList
	}
	return g, nil
}

func (g gitPane) discard(row gitRow) (gitPane, tea.Cmd) {
	path := row.change.Path
	untracked := row.change.Untracked
	run := gitQuiet(func(repo gitutil.Repo) error {
		if err := repo.Discard(path, untracked); err != nil {
			return err
		}
		status, err := repo.Status()
		if err != nil {
			return nil
		}
		for _, change := range status.Changes {
			if change.Path == path && gitIsUnstaged(change) {
				return fmt.Errorf("git could not discard %s, it is a submodule or a nested repository, remove it by hand", inline(path))
			}
		}
		return nil
	})
	return g.startOp(gitOp{busy: "discarding", done: "discarded " + inline(path), run: run})
}

func (g gitPane) beginInput(mode gitMode, prompt string) gitPane {
	g.input.Reset()
	g.input.Prompt = prompt
	_ = g.input.Focus()
	g.mode = mode
	return g
}

func (g gitPane) endInput(mode gitMode) gitPane {
	g.input.Reset()
	g.input.Blur()
	g.mode = mode
	return g
}

func (g gitPane) typeInto(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	var cmd tea.Cmd
	g.input, cmd = g.input.Update(msg)
	return g, cmd
}

func (g gitPane) commitKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	switch msg.String() {
	case "enter":
		message := g.input.Value()
		return g.startOp(gitOp{busy: "committing", done: "committed", run: func(repo gitutil.Repo) (string, error) { return repo.Commit(message) }})
	case "esc":
		return g.endInput(gitModeList), nil
	}
	return g.typeInto(msg)
}

func (g gitPane) openBranches() (gitPane, tea.Cmd) {
	g.mode = gitModeBranches
	g.branches = nil
	g.branchCursor = 0
	g.branchesLoading = true
	g.branchSeq++
	return g, gitBranchesCmd(g.repo, g.branchSeq)
}

func (g gitPane) branchKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	return g.press(gitBranchKeys, msg.String())
}

func (g gitPane) stepBranch(delta int) gitPane {
	g.branchCursor = max(0, min(g.branchCursor+delta, len(g.branches)-1))
	return g
}

func (g gitPane) switchBranch() (gitPane, tea.Cmd) {
	if g.branchCursor < 0 || g.branchCursor >= len(g.branches) {
		return g, nil
	}
	branch := g.branches[g.branchCursor]
	name := inline(branch.Name)
	if branch.Current {
		g.note = gitNote{text: "already on " + name}
		g.mode = gitModeList
		return g, nil
	}
	run := gitQuiet(func(repo gitutil.Repo) error { return repo.Switch(branch.Name, branch.Remote) })
	return g.startOp(gitOp{busy: "switching", done: "switched to " + name, run: run})
}

func (g gitPane) newBranchKey(msg tea.KeyMsg) (gitPane, tea.Cmd) {
	switch msg.String() {
	case "enter":
		name := strings.TrimSpace(g.input.Value())
		run := gitQuiet(func(repo gitutil.Repo) error { return repo.CreateBranch(name) })
		return g.startOp(gitOp{busy: "creating branch", done: "created and switched to " + inline(name), run: run})
	case "esc":
		return g.endInput(gitModeBranches), nil
	}
	return g.typeInto(msg)
}
