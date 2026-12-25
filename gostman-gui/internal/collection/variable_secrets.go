package collection

import (
	"time"

	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/secretstore"
)

type SecretRef struct {
	Kind  string `json:"kind"`
	Owner string `json:"owner"`
	Name  string `json:"name"`
}

func sharedVariablesList(variables, meta string) []workspace.Environment {
	return []workspace.Environment{{Id: sharedVariablesListId, Variables: variables, Meta: meta}}
}

func (c *Collection) withoutSharedSecrets(scope, variables, meta string) (string, error) {
	stripped, err := c.vault.WithoutSecrets(sharedVariablesList(variables, meta), scope+sharedVariablesScope)
	if err != nil {
		return "", err
	}
	return stripped[0].Variables, nil
}

func (c *Collection) withSharedSecrets(variables, meta string, file *secretstore.File) (string, map[string][]string) {
	filled, gaps := c.vault.WithSecrets(sharedVariablesList(variables, meta), c.secretScope()+sharedVariablesScope, file)
	return filled[0].Variables, gaps
}

func folderVariableLists(folders []appdata.Folder) []workspace.Environment {
	lists := make([]workspace.Environment, len(folders))
	for i, folder := range folders {
		lists[i] = workspace.Environment{Id: folder.Id, Variables: folder.CollectionVariables, Meta: folder.CollectionVariablesMeta}
	}
	return lists
}

func withFolderVariableLists(folders []appdata.Folder, lists []workspace.Environment) []appdata.Folder {
	updated := make([]appdata.Folder, len(folders))
	for i, folder := range folders {
		updated[i] = folder
		updated[i].CollectionVariables = lists[i].Variables
	}
	return updated
}

func (c *Collection) withoutFolderSecrets(folders []appdata.Folder) ([]appdata.Folder, error) {
	stripped, err := c.vault.WithoutSecrets(folderVariableLists(folders), c.secretScope()+folderVariablesScope)
	if err != nil {
		return nil, err
	}
	return withFolderVariableLists(folders, stripped), nil
}

func (c *Collection) withFolderSecrets(folders []appdata.Folder, file *secretstore.File) ([]appdata.Folder, map[string][]string) {
	filled, gaps := c.vault.WithSecrets(folderVariableLists(folders), c.secretScope()+folderVariablesScope, file)
	return withFolderVariableLists(folders, filled), gaps
}

func (d *Data) ForgetSecrets(refs []SecretRef) error {
	keys := make([]string, 0, len(refs))
	for _, ref := range refs {
		scope, err := d.c.secretScopeOfKind(ref.Kind)
		if err != nil {
			return err
		}
		keys = append(keys, secretstore.Key(scope, ref.Owner, ref.Name))
	}
	return d.c.vault.Forget(keys, time.Now())
}
