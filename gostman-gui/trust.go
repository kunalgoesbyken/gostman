package main

import "errors"

func folderTrust(root string) (bool, error) {
	memory, err := recallWorkspace(root)
	return memory.Trusted, err
}

func trustedFolder(root string) bool {
	trusted, err := folderTrust(root)
	return err == nil && trusted
}

func requireTrust(root, refusal string) error {
	if !trustedFolder(root) {
		return errors.New(refusal)
	}
	return nil
}

func isTrustedHere() bool {
	store, isFolder := storage.current().(folderStore)
	return !isFolder || trustedFolder(store.folder.Root())
}
