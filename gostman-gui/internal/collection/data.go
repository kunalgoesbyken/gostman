package collection

import (
	"github.com/google/uuid"
	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
)

type Data struct {
	c *Collection
}

func NewData(c *Collection) *Data {
	return &Data{c: c}
}

func (d *Data) LoadData() (appdata.SavedData, error) {
	return d.c.loadData()
}

func (d *Data) SaveRequest(request workspace.Request) (workspace.Request, error) {
	saved, err := d.SaveRequests([]workspace.Request{request})
	if err != nil {
		return workspace.Request{}, err
	}
	return saved[0], nil
}

func (d *Data) SaveRequests(requests []workspace.Request) ([]workspace.Request, error) {
	for i := range requests {
		if requests[i].Id == "" {
			requests[i].Id = uuid.NewString()
		}
	}
	store, err := d.c.ready()
	if err != nil {
		return nil, err
	}
	return requests, store.saveRequests(requests)
}

func (d *Data) DeleteRequests(ids []string) error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	return store.deleteRequests(ids)
}

func (d *Data) SaveFolders(folders []appdata.Folder) error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	stripped, err := d.c.withoutFolderSecrets(folders)
	if err != nil {
		return err
	}
	return store.saveFolders(stripped)
}

func (d *Data) SaveFlows(flows []workspace.Flow) error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	return store.saveFlows(flows)
}

func (d *Data) SaveSpecs(specs []workspace.Spec) ([]workspace.Spec, error) {
	store, err := d.c.ready()
	if err != nil {
		return nil, err
	}
	return store.saveSpecs(specs)
}

func (d *Data) ShareSiblingOrder() error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	return store.shareOrder()
}

func (d *Data) SaveEnvironments(environments []workspace.Environment, activeId string) error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	stripped, err := d.c.vault.WithoutSecrets(environments, d.c.secretScope())
	if err != nil {
		return err
	}
	return store.saveEnvironments(stripped, activeId)
}

func (d *Data) SaveScopes(globals []workspace.Environment, activeGlobalId string, collectionVariables string, collectionVariablesMeta string) error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	stripped, err := d.c.vault.WithoutSecrets(globals, globalSecretScope)
	if err != nil {
		return err
	}
	if err := appdata.Mutate(func(data *appdata.SavedData) {
		data.Globals = stripped
		data.ActiveGlobalId = activeGlobalId
	}); err != nil {
		return err
	}
	plain, err := d.c.withoutSharedSecrets(d.c.secretScope(), collectionVariables, collectionVariablesMeta)
	if err != nil {
		return err
	}
	return store.saveVariables(plain, collectionVariablesMeta)
}

func (d *Data) SaveCollectionSettings(settings workspace.Settings) error {
	store, err := d.c.ready()
	if err != nil {
		return err
	}
	return store.saveSettings(settings)
}
