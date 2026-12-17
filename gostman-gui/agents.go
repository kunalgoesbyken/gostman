package main

import (
	"errors"

	"github.com/kunalgoesbyken/gostman/agent"
)

var (
	errNeedsFolderWorkspace = errors.New("open a workspace folder to allow hosts for its agents")
	errWorkspaceChanged     = errors.New("the open workspace is not the one the list was read from; reopen Agent activity and try again")
)

func (a *App) AgentActivity(addresses []string) (agent.Activity, error) {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return agent.ReachOf(addresses), nil
	}
	return agent.ActivityOf(store.folder, addresses)
}

func agentApprovals(workspace string) (agent.Approvals, error) {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return agent.Approvals{}, errNeedsFolderWorkspace
	}
	if store.folder.Root() != workspace {
		return agent.Approvals{}, errWorkspaceChanged
	}
	return agent.OpenApprovals(appFolder, workspace), nil
}

func (a *App) AllowAgentHost(workspace, host string) error {
	approvals, err := agentApprovals(workspace)
	if err != nil {
		return err
	}
	return approvals.Allow(host)
}

func (a *App) RevokeAgentHost(workspace, host string) error {
	approvals, err := agentApprovals(workspace)
	if err != nil {
		return err
	}
	return approvals.Revoke(host)
}
