package collection

import (
	"os"

	"github.com/kunalgoesbyken/gostman/workspace"
)

const untrustedProcessEnvironment = "this folder is not trusted yet, so it cannot read environment variables; trust the folder first"

type Trusted struct {
	c *Collection
}

func NewTrusted(c *Collection) *Trusted {
	return &Trusted{c: c}
}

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

func (t *Trusted) ProcessEnvironment() (ProcessEnvironment, error) {
	store, isFolder := t.c.active().(folderStore)
	if !isFolder {
		return emptyProcessEnvironment(), nil
	}
	return processEnvironmentOf(store.folder)
}

func (t *Trusted) AllowProcessVariables(names []string) (ProcessEnvironment, error) {
	store, isFolder := t.c.active().(folderStore)
	if !isFolder {
		return emptyProcessEnvironment(), nil
	}
	if err := RequireTrust(store.folder.Root(), untrustedProcessEnvironment); err != nil {
		return emptyProcessEnvironment(), err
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

func (t *Trusted) ScriptModules() (map[string]string, error) {
	store, isFolder := t.c.active().(folderStore)
	if !isFolder {
		return map[string]string{}, nil
	}
	trusted, err := FolderTrust(store.folder.Root())
	if err != nil {
		return nil, err
	}
	if !trusted {
		return map[string]string{}, nil
	}
	return workspace.ReadScriptModules(store.folder.Root())
}
