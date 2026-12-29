package collection

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
)

const emptyVariables = "{}"

func trust(memory *workspaceMemory) {
	memory.Trusted = true
}

type folderStore struct {
	folder *workspace.Workspace
}

func toFileFolders(folders []appdata.Folder) []workspace.Folder {
	converted := make([]workspace.Folder, len(folders))
	for i, folder := range folders {
		converted[i] = folder.Folder
	}
	return converted
}

func toFileCollection(data appdata.SavedData) workspace.Collection {
	return workspace.Collection{
		Requests:      data.Requests,
		Folders:       toFileFolders(data.Folders),
		Environments:  data.Environments,
		Variables:     data.CollectionVariables,
		VariablesMeta: data.CollectionVariablesMeta,
		Settings:      data.CollectionSettings,
		SharedOrder:   data.SharedOrder,
		Flows:         data.Flows,
		Specs:         data.Specs,
	}
}

func withoutBlankAuth(request workspace.Request) workspace.Request {
	if workspace.IsBlankAuth(request.Auth) {
		request.Auth = engine.Auth{}
	}
	return request
}

func fromFileRequests(loaded []workspace.Request, memory workspaceMemory) []workspace.Request {
	requests := make([]workspace.Request, len(loaded))
	for i, request := range loaded {
		requests[i] = withoutBlankAuth(memory.withTokens(request))
	}
	return requests
}

func fromFileFolders(loaded []workspace.Folder, memory workspaceMemory) []appdata.Folder {
	folders := make([]appdata.Folder, len(loaded))
	for i, folder := range loaded {
		folders[i] = appdata.Folder{Folder: folder, IsOpen: !memory.isCollapsed(folder.Id)}
	}
	return folders
}

func (s folderStore) collection(data appdata.SavedData) (appdata.SavedData, error) {
	memory, err := recallWorkspace(s.folder.Root())
	if err != nil {
		return data, err
	}
	loaded := s.folder.Collection()
	data.Variables = ""
	data.Requests = fromFileRequests(loaded.Requests, memory)
	data.Folders = fromFileFolders(loaded.Folders, memory)
	data.Environments = loaded.Environments
	data.ActiveEnvironmentId = memory.ActiveEnvironmentId
	data.CollectionVariables = loaded.Variables
	data.CollectionVariablesMeta = loaded.VariablesMeta
	data.CollectionSettings = loaded.Settings
	data.SharedOrder = loaded.SharedOrder
	data.Flows = loaded.Flows
	data.Specs = loaded.Specs
	data.DotEnv = s.folder.DotEnv()
	data.Restricted = !memory.Trusted
	return data, nil
}

func (s folderStore) remember(update func(memory *workspaceMemory)) error {
	return mutateWorkspaceState(func(state *workspaceState) {
		memory := state.memoryOf(s.folder.Root())
		update(&memory)
		state.Folders[s.folder.Root()] = memory
	})
}

func (s folderStore) saveRequests(requests []workspace.Request) error {
	if err := s.remember(func(memory *workspaceMemory) { memory.keepTokens(requests) }); err != nil {
		return err
	}
	return s.folder.SaveRequests(requests)
}

func (s folderStore) deleteRequests(ids []string) error {
	forget := func(memory *workspaceMemory) {
		for _, id := range ids {
			delete(memory.Tokens, id)
		}
	}
	if err := s.remember(forget); err != nil {
		return err
	}
	return s.folder.DeleteRequests(ids)
}

func (s folderStore) saveFolders(folders []appdata.Folder) error {
	if err := s.remember(func(memory *workspaceMemory) { memory.keepCollapsed(folders) }); err != nil {
		return err
	}
	return s.folder.SaveFolders(toFileFolders(folders))
}

func isUntouchedDefault(environments []workspace.Environment) bool {
	return len(environments) == 1 && environments[0].Name == appdata.DefaultEnvironmentName && environments[0].Variables == emptyVariables
}

func (s folderStore) saveEnvironments(environments []workspace.Environment, activeId string) error {
	if err := s.remember(func(memory *workspaceMemory) { memory.ActiveEnvironmentId = activeId }); err != nil {
		return err
	}
	if isUntouchedDefault(environments) && s.folder.EnvironmentCount() == 0 {
		return nil
	}
	return s.folder.SaveEnvironments(environments)
}

func (s folderStore) saveVariables(text, meta string) error {
	return s.folder.SaveMarkedVariables(text, meta)
}

func (s folderStore) saveSettings(settings workspace.Settings) error {
	return s.folder.SaveSettings(settings)
}

func (s folderStore) saveFlows(flows []workspace.Flow) error {
	return s.folder.SaveFlows(flows)
}

func (s folderStore) saveSpecs(specs []workspace.Spec) ([]workspace.Spec, error) {
	return s.folder.SaveSpecs(specs)
}

func (s folderStore) shareOrder() error {
	return s.folder.MarkSharedOrder()
}
