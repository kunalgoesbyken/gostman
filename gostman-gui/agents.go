package main

import "github.com/kunalgoesbyken/gostman/agent"

func (a *App) AgentActivity(addresses []string) (agent.Activity, error) {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return agent.ReachOf(addresses), nil
	}
	return agent.ActivityOf(store.folder, addresses)
}
