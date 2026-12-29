package collection

import (
	"errors"
	"fmt"
	"slices"

	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/secretstore"
)

func (w *Workspaces) SaveCollectionToFolder(path string) (WorkspaceStatus, error) {
	chosen, err := chosenFolder(path)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	data, err := w.c.loadData()
	if err != nil {
		return WorkspaceStatus{}, err
	}
	target, _, err := placement(chosen)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	shared, renamed := sharedEnvironments(data.Environments, data.Folders)
	stripped, secrets := secretstore.Split(shared)
	data.Environments = stripped
	_, sharedSecrets := secretstore.Split(sharedVariablesList(data.CollectionVariables, data.CollectionVariablesMeta))
	_, folderSecrets := secretstore.Split(folderVariableLists(data.Folders))
	folder, err := workspace.Create(target, toFileCollection(data))
	if errors.Is(err, workspace.ErrNotEmpty) {
		return WorkspaceStatus{}, errors.New(occupiedFolder)
	}
	if err != nil {
		return WorkspaceStatus{}, err
	}
	if err := w.c.bindSecretScope(folder); err != nil {
		return WorkspaceStatus{}, err
	}
	scope := ScopeOfFolder(folder.Root())
	if err := w.c.vault.Keep(scope, secrets); err != nil {
		return WorkspaceStatus{}, err
	}
	if err := w.c.vault.Keep(scope+sharedVariablesScope, sharedSecrets); err != nil {
		return WorkspaceStatus{}, err
	}
	if err := w.c.vault.Keep(scope+folderVariablesScope, folderSecrets); err != nil {
		return WorkspaceStatus{}, err
	}
	store := folderStore{folder: folder}
	err = store.remember(func(memory *workspaceMemory) {
		trust(memory)
		memory.ActiveEnvironmentId = data.ActiveEnvironmentId
		memory.keepTokens(data.Requests)
		memory.keepCollapsed(data.Folders)
	})
	if err != nil {
		return WorkspaceStatus{}, err
	}
	w.c.announcePlacement(chosen, target)
	for _, notice := range renamed {
		w.c.core.Announce(notice)
	}
	return w.c.Activate(folder)
}

func sharedEnvironments(environments []workspace.Environment, folders []appdata.Folder) ([]workspace.Environment, []string) {
	names := map[string]string{}
	for _, folder := range folders {
		names[folder.Id] = folder.Name
	}
	scopeOf := func(environment workspace.Environment) string {
		if _, known := names[environment.FolderId]; known {
			return environment.FolderId
		}
		return ""
	}
	scopes := map[string]map[string]bool{}
	taken := map[string]bool{}
	for _, environment := range environments {
		if scopes[environment.Name] == nil {
			scopes[environment.Name] = map[string]bool{}
		}
		scopes[environment.Name][scopeOf(environment)] = true
		taken[environment.Name] = true
	}
	var notices []string
	shared := slices.Clone(environments)
	for i, environment := range shared {
		scope := scopeOf(environment)
		if scope == "" || len(scopes[environment.Name]) < 2 {
			continue
		}
		renamed := unusedName(fmt.Sprintf("%s (%s)", environment.Name, names[scope]), taken)
		notices = append(notices, fmt.Sprintf(renamedEnvironment, environment.Name, names[scope], renamed))
		shared[i].Name = renamed
	}
	return shared, notices
}

func unusedName(wanted string, taken map[string]bool) string {
	name := wanted
	for count := 2; taken[name]; count++ {
		name = fmt.Sprintf("%s %d", wanted, count)
	}
	taken[name] = true
	return name
}
