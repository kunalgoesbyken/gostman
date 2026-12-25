package collection

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/secretstore"
)

func (c *Collection) loadData() (appdata.SavedData, error) {
	if err := c.core.AwaitReady(); err != nil {
		return appdata.SavedData{}, err
	}
	data, err := appdata.Read(func(stored appdata.SavedData) (appdata.SavedData, error) {
		return c.active().collection(stored)
	})
	if err != nil {
		return appdata.SavedData{}, err
	}
	if !data.Restricted {
		file := &secretstore.File{}
		data.SecretGaps = map[string]map[string][]string{}
		data.Environments, data.SecretGaps[gapEnvironment] = c.vault.WithSecrets(data.Environments, c.secretScope(), file)
		data.Globals, data.SecretGaps[gapGlobal] = c.vault.WithSecrets(data.Globals, globalSecretScope, file)
		data.CollectionVariables, data.SecretGaps[gapCollection] = c.withSharedSecrets(data.CollectionVariables, data.CollectionVariablesMeta, file)
		data.Folders, data.SecretGaps[gapFolder] = c.withFolderSecrets(data.Folders, file)
	}
	if data.Requests == nil {
		data.Requests = []workspace.Request{}
	}
	if data.Folders == nil {
		data.Folders = []appdata.Folder{}
	}
	if data.History == nil {
		data.History = []appdata.HistoryEntry{}
	}
	if data.Cookies == nil {
		data.Cookies = []engine.CookieInfo{}
	}
	if data.Flows == nil {
		data.Flows = []workspace.Flow{}
	}
	if data.Specs == nil {
		data.Specs = []workspace.Spec{}
	}
	if data.Settings.Certificates == nil {
		data.Settings.Certificates = []appdata.CertificateFiles{}
	}
	return data, nil
}
