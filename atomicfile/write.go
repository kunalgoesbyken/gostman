package atomicfile

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"time"
)

const (
	defaultPattern = ".atomic-*.tmp"
	renameTries    = 100
	renamePause    = 2 * time.Millisecond
)

type Options struct {
	Mode    fs.FileMode
	Folder  fs.FileMode
	Pattern string
	Sync    bool
}

func Write(path string, content []byte, options Options) error {
	directory := filepath.Dir(path)
	if options.Folder != 0 {
		if err := os.MkdirAll(directory, options.Folder); err != nil {
			return err
		}
	}
	pattern := options.Pattern
	if pattern == "" {
		pattern = defaultPattern
	}
	staging, err := os.CreateTemp(directory, pattern)
	if err != nil {
		return err
	}
	name := staging.Name()
	err = fill(staging, content, options.Sync)
	if mode := modeFor(path, options.Mode); err == nil && mode != 0 {
		err = os.Chmod(name, mode)
	}
	if err == nil {
		err = replace(name, path)
	}
	if err != nil {
		os.Remove(name)
	}
	return err
}

func modeFor(path string, wanted fs.FileMode) fs.FileMode {
	if info, err := os.Stat(path); err == nil && info.Mode().IsRegular() && wanted != 0 {
		return wanted & info.Mode().Perm()
	}
	return wanted
}

func replace(from, to string) error {
	var err error
	for attempt := 0; attempt < renameTries; attempt++ {
		err = os.Rename(from, to)
		if err == nil || runtime.GOOS != "windows" || !errors.Is(err, fs.ErrPermission) {
			return err
		}
		time.Sleep(renamePause)
	}
	return err
}

func fill(file *os.File, content []byte, sync bool) error {
	_, err := file.Write(content)
	if err == nil && sync {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	return err
}
