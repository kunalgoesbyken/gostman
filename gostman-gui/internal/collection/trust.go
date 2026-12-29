package collection

import "errors"

func FolderTrust(root string) (bool, error) {
	memory, err := recallWorkspace(root)
	return memory.Trusted, err
}

func TrustedFolder(root string) bool {
	trusted, err := FolderTrust(root)
	return err == nil && trusted
}

func RequireTrust(root, refusal string) error {
	if !TrustedFolder(root) {
		return errors.New(refusal)
	}
	return nil
}

func (c *Collection) IsTrusted() bool {
	store, isFolder := c.active().(folderStore)
	return !isFolder || TrustedFolder(store.folder.Root())
}
