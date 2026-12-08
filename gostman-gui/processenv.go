package main

import (
	"errors"
	"os"

	"github.com/kunalgoesbyken/gostman/workspace"
)

const untrustedProcessEnvironment = "this folder is not trusted yet, so it cannot read environment variables; trust the folder first"

type ProcessEnvironment struct {
	Names  []string          `json:"names"`
	Values map[string]string `json:"values"`
}

func emptyProcessEnvironment() ProcessEnvironment {
	return ProcessEnvironment{Names: []string{}, Values: map[string]string{}}
}

func processEnvironmentOf(folder *workspace.Workspace) (ProcessEnvironment, error) {
	memory, err := recallWorkspace(folder.Root())
	if err != nil {
		return emptyProcessEnvironment(), err
	}
	names := memory.ProcessVariables
	if names == nil {
		names = []string{}
	}
	return ProcessEnvironment{Names: names, Values: workspace.ProcessValues(memory.Trusted, names, folder.DotEnv(), os.LookupEnv)}, nil
}

func (a *App) ProcessEnvironment() (ProcessEnvironment, error) {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return emptyProcessEnvironment(), nil
	}
	return processEnvironmentOf(store.folder)
}

func (a *App) AllowProcessVariables(names []string) (ProcessEnvironment, error) {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return emptyProcessEnvironment(), nil
	}
	if memory, err := recallWorkspace(store.folder.Root()); err != nil || !memory.Trusted {
		return emptyProcessEnvironment(), errors.New(untrustedProcessEnvironment)
	}
	cleaned, err := workspace.CleanProcessNames(names)
	if err != nil {
		return emptyProcessEnvironment(), err
	}
	if err := store.remember(func(memory *workspaceMemory) { memory.ProcessVariables = cleaned }); err != nil {
		return emptyProcessEnvironment(), err
	}
	return processEnvironmentOf(store.folder)
}
