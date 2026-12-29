package collection

import (
	"fmt"

	"github.com/kunalgoesbyken/gostman/workspace"
)

type WorkspaceStatus struct {
	Path       string              `json:"path"`
	Name       string              `json:"name"`
	Workspaces []WorkspaceEntry    `json:"workspaces"`
	Problems   []workspace.Problem `json:"problems"`
	Notice     string              `json:"notice"`

	Unreachable bool `json:"unreachable"`
}

func (c *Collection) readStatus() (WorkspaceStatus, error) {
	state, err := readWorkspaceState()
	if err != nil {
		return WorkspaceStatus{}, err
	}
	status := WorkspaceStatus{Workspaces: workspaceEntries(state), Problems: []workspace.Problem{}}
	if folder := c.OpenFolder(); folder != nil {
		status.Path, status.Name, status.Problems = folder.Root(), state.displayName(folder.Root()), folder.Problems()
		status.Unreachable = !folder.Reachable()
	}
	return status, nil
}

func (c *Collection) currentStatus() (WorkspaceStatus, error) {
	status, err := c.readStatus()
	if err != nil {
		return WorkspaceStatus{}, err
	}
	status.Notice = c.core.TakeNotice()
	return status, nil
}

func (c *Collection) Activate(folder *workspace.Workspace) (WorkspaceStatus, error) {
	if err := c.bindSecretScope(folder); err != nil {
		return WorkspaceStatus{}, err
	}
	if err := mutateWorkspaceState(func(state *workspaceState) { state.open(folder.Root()) }); err != nil {
		return WorkspaceStatus{}, err
	}
	c.use(folderStore{folder: folder})
	return c.currentStatus()
}

func (c *Collection) RequireReachableFolder() error {
	if folder := c.OpenFolder(); folder != nil && !folder.Reachable() {
		return fmt.Errorf("%w: %s", workspace.ErrUnreachable, folder.Root())
	}
	return nil
}
