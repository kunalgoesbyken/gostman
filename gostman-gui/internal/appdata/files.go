package appdata

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/atomicfile"
	"github.com/kunalgoesbyken/gostman/responses"
)

const (
	PrivateFile   = 0o600
	PrivateFolder = 0o700
	folderName    = "Gostman"

	WindowStateFile = "window-state.json"
	WindowThemeFile = "window-theme"
	WindowFrameFile = "window-frame"

	foreignFolder = "refusing to delete %q: it is not the Gostman data folder"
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

func PreferenceFiles() []string {
	return []string{WindowStateFile, WindowThemeFile, WindowFrameFile}
}

func Clear(keep ...string) error {
	if !filepath.IsAbs(Dir) || filepath.Base(Dir) != folderName {
		return fmt.Errorf(foreignFolder, Dir)
	}
	entries, err := os.ReadDir(Dir)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	var failures []error
	for _, entry := range entries {
		if slices.ContainsFunc(keep, func(name string) bool { return strings.EqualFold(name, entry.Name()) }) {
			continue
		}
		failures = append(failures, removeEntry(filepath.Join(Dir, entry.Name())))
	}
	return errors.Join(failures...)
}

func removeEntry(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return nil
	}
	if info.Mode()&(os.ModeSymlink|os.ModeIrregular) != 0 {
		return os.Remove(path)
	}
	return os.RemoveAll(path)
}
