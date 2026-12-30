package collection

import (
	"errors"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
)

func chosenFolder(path string) (string, error) {
	if strings.TrimSpace(path) == "" {
		return "", errors.New(NoFolderChosen)
	}
	return filepath.Abs(path)
}

func createTrusted(path string) (*workspace.Workspace, error) {
	folder, err := workspace.Create(path, workspace.Collection{SharedOrder: true})
	if err != nil {
		return nil, err
	}
	scope, err := ownScope(folder)
	if err != nil {
		return nil, err
	}
	return folder, folderStore{folder: folder}.remember(func(memory *workspaceMemory) {
		trust(memory)
		memory.SecretScope = scope
	})
}

func placement(path string) (string, workspace.State, error) {
	state, err := workspace.Inspect(path)
	if err != nil || state != workspace.Foreign {
		return path, state, err
	}
	nested := filepath.Join(path, NestedWorkspace)
	state, err = workspace.Inspect(nested)
	return nested, state, err
}

func (c *Collection) announcePlacement(path, target string) {
	if target != path {
		c.core.Announce(fmt.Sprintf(nestedNotice, filepath.Base(path), NestedWorkspace))
	}
}

func openOrCreateAt(path, target string, state workspace.State) (*workspace.Workspace, error) {
	switch {
	case state == workspace.Existing:
		return workspace.Open(target)
	case state == workspace.Empty, state == workspace.Missing && target != path:
		return createTrusted(target)
	case state == workspace.Missing:
		return nil, errors.New(missingFolder)
	}
	return nil, errors.New(foreignFolder)
}

func (c *Collection) openOrCreate(path string) (*workspace.Workspace, error) {
	target, state, err := placement(path)
	if err != nil {
		return nil, err
	}
	folder, err := openOrCreateAt(path, target, state)
	if err == nil {
		c.announcePlacement(path, target)
	}
	return folder, err
}

func Reopen(path string) (*workspace.Workspace, error) {
	state, err := workspace.Inspect(path)
	if err == nil && state == workspace.Missing {
		return nil, errors.New(missingFolder)
	}
	if err == nil && state != workspace.Existing {
		return nil, errors.New(notWorkspace)
	}
	return workspace.Open(path)
}

func (c *Collection) Restore() {
	state, err := readWorkspaceState()
	if err != nil || state.Current == "" {
		return
	}
	folder, err := Reopen(state.Current)
	if err == nil {
		err = c.bindSecretScope(folder)
	}
	if err == nil {
		c.use(folderStore{folder: folder})
		return
	}
	c.core.Announce(fmt.Sprintf(fallbackNotice, state.Current, err))
	mutateWorkspaceState(func(state *workspaceState) { state.Current = "" })
}

func (c *Collection) Forget() error {
	c.use(appDataStore{})
	return clearWorkspaceState()
}
