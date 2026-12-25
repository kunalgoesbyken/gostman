package collection

import (
	"errors"
	"os"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
)

func isSameFolder(a, b string) bool {
	if a == b {
		return true
	}
	first, err := os.Stat(a)
	if err != nil {
		return false
	}
	second, err := os.Stat(b)
	return err == nil && os.SameFile(first, second)
}

func (c *Collection) checkMove(from string, folder *workspace.Workspace) error {
	state, err := readWorkspaceState()
	if err != nil {
		return err
	}
	to := folder.Root()
	if _, remembered := state.Folders[to]; remembered || state.isKnown(to) || state.isPinned(to) {
		return errors.New(listedFolder)
	}
	id, isShared := strings.CutPrefix(ScopeOfFolder(from), sharedScopePrefix)
	current, err := folder.ID()
	if err != nil {
		return err
	}
	if isShared && current != id {
		return errors.New(differentFolder)
	}
	if c.moveQuestion == nil || !c.moveQuestion(from, to) {
		return errors.New(notConfirmed)
	}
	return nil
}

func (w *Workspaces) RelocateWorkspace(path string) (WorkspaceStatus, error) {
	old := w.c.OpenFolder()
	if old == nil {
		return WorkspaceStatus{}, errNoOpenWorkspace
	}
	chosen, err := chosenFolder(path)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	target, state, err := placement(chosen)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	if state != workspace.Existing {
		return WorkspaceStatus{}, errors.New(notWorkspace)
	}
	folder, err := workspace.Open(target)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	from := old.Root()
	if isSameFolder(from, folder.Root()) {
		folder = old
		if err := old.Reload(); err != nil {
			return WorkspaceStatus{}, err
		}
	} else {
		if old.Reachable() {
			return WorkspaceStatus{}, errors.New(folderIsBack)
		}
		if err := w.c.checkMove(from, folder); err != nil {
			return WorkspaceStatus{}, err
		}
		if err := mutateWorkspaceState(func(state *workspaceState) { state.relocate(from, folder.Root()) }); err != nil {
			return WorkspaceStatus{}, err
		}
		w.c.use(folderStore{folder: folder})
	}
	w.c.watch.compareAway(folder.Root())
	w.c.watch.forget()
	return w.c.currentStatus()
}
