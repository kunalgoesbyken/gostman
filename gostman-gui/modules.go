package main

import "github.com/kunalgoesbyken/gostman/workspace"

func (a *App) ScriptModules() (map[string]string, error) {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return map[string]string{}, nil
	}
	trusted, err := folderTrust(store.folder.Root())
	if err != nil {
		return nil, err
	}
	if !trusted {
		return map[string]string{}, nil
	}
	return workspace.ReadScriptModules(store.folder.Root())
}
