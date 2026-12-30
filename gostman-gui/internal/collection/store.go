package collection

import (
	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
)

type collectionStore interface {
	collection(data appdata.SavedData) (appdata.SavedData, error)
	saveRequests(requests []workspace.Request) error
	deleteRequests(ids []string) error
	saveFolders(folders []appdata.Folder) error
	saveEnvironments(environments []workspace.Environment, activeId string) error
	saveVariables(text, meta string) error
	saveSettings(settings workspace.Settings) error
	saveFlows(flows []workspace.Flow) error
	saveSpecs(specs []workspace.Spec) ([]workspace.Spec, error)
	shareOrder() error
}

type appDataStore struct{}

func (appDataStore) collection(data appdata.SavedData) (appdata.SavedData, error) {
	return data, nil
}

func (appDataStore) saveRequests(requests []workspace.Request) error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		positions := make(map[string]int, len(data.Requests))
		for i, saved := range data.Requests {
			positions[saved.Id] = i
		}
		for _, request := range requests {
			if position, exists := positions[request.Id]; exists {
				data.Requests[position] = request
				continue
			}
			positions[request.Id] = len(data.Requests)
			data.Requests = append(data.Requests, request)
		}
	})
}

func (appDataStore) deleteRequests(ids []string) error {
	removed := make(map[string]bool, len(ids))
	for _, id := range ids {
		removed[id] = true
	}
	return appdata.Mutate(func(data *appdata.SavedData) {
		kept := data.Requests[:0]
		for _, request := range data.Requests {
			if !removed[request.Id] {
				kept = append(kept, request)
			}
		}
		data.Requests = kept
	})
}

func (appDataStore) saveFolders(folders []appdata.Folder) error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		data.Folders = folders
	})
}

func (appDataStore) saveEnvironments(environments []workspace.Environment, activeId string) error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		data.Variables = ""
		data.Environments = environments
		data.ActiveEnvironmentId = activeId
	})
}

func (appDataStore) saveVariables(text, meta string) error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		data.CollectionVariables = text
		data.CollectionVariablesMeta = meta
	})
}

func (appDataStore) saveSettings(settings workspace.Settings) error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		data.CollectionSettings = settings
	})
}

func (appDataStore) saveFlows(flows []workspace.Flow) error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		data.Flows = flows
	})
}

func (appDataStore) saveSpecs(specs []workspace.Spec) ([]workspace.Spec, error) {
	return specs, appdata.Mutate(func(data *appdata.SavedData) {
		data.Specs = specs
	})
}

func (appDataStore) shareOrder() error {
	return appdata.Mutate(func(data *appdata.SavedData) {
		data.SharedOrder = true
	})
}
