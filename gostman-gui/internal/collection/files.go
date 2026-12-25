package collection

import (
	"fmt"
	"os"

	"github.com/kunalgoesbyken/gostman/engine"
)

func (c *Collection) WorkspaceFiles() engine.FileReader {
	store, isFolder := c.active().(folderStore)
	if !isFolder {
		return engine.LocalFiles()
	}
	root := store.folder.Root()
	read := engine.FolderFiles(root)
	return func(path string) ([]byte, error) {
		if err := RequireTrust(root, untrustedFiles); err != nil {
			return nil, err
		}
		return read(path)
	}
}

func (c *Collection) WorkspaceAttachments() engine.FileOpener {
	open := engine.LocalOpener()
	store, isFolder := c.active().(folderStore)
	if !isFolder {
		return open
	}
	root := store.folder.Root()
	return func(path string) (*os.File, error) {
		if err := RequireTrust(root, untrustedFiles); err != nil {
			return nil, err
		}
		return open(path)
	}
}

func (w *Workspaces) AttachmentSize(path string) (int64, error) {
	file, err := w.c.WorkspaceAttachments()(path)
	if err != nil {
		return 0, err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return 0, err
	}
	if !info.Mode().IsRegular() {
		return 0, fmt.Errorf("%q is not a regular file", path)
	}
	return info.Size(), nil
}
