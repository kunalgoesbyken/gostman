package collection

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"

	"gostman-gui/internal/appdata"
)

const trashAppDataFile = "trash.json"

func TrashPath() string {
	return filepath.Join(appdata.Dir, trashAppDataFile)
}

func (d *Data) ReadTrash() (string, error) {
	if folder := d.c.OpenFolder(); folder != nil {
		return folder.ReadTrash()
	}
	content, err := os.ReadFile(TrashPath())
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	return string(content), err
}

func (d *Data) WriteTrash(text string) error {
	if folder := d.c.OpenFolder(); folder != nil {
		return folder.WriteTrash(text)
	}
	return appdata.ReplacePrivateFile(TrashPath(), []byte(text))
}
