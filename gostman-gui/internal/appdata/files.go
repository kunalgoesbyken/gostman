package appdata

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/kunalgoesbyken/gostman/atomicfile"
	"github.com/kunalgoesbyken/gostman/responses"
)

const (
	PrivateFile   = 0o600
	PrivateFolder = 0o700
)

var Dir = responses.DataFolder()

func ReplacePrivateFile(path string, content []byte) error {
	return replaceContents(path, content, true)
}

func writeAtomic(path, label string, content []byte, durable bool) error {
	if err := replaceContents(path, content, durable); err != nil {
		return fmt.Errorf("failed to write %s: %w", label, err)
	}
	return nil
}

func replaceContents(path string, content []byte, durable bool) error {
	folder := filepath.Dir(path)
	if err := os.MkdirAll(folder, PrivateFolder); err != nil {
		return err
	}
	if err := os.Chmod(folder, PrivateFolder); err != nil {
		return err
	}
	return atomicfile.Write(path, content, atomicfile.Options{Mode: PrivateFile, Sync: durable})
}

func RemoveIfPresent(paths ...string) error {
	for _, path := range paths {
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
	}
	return nil
}

func Exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}
