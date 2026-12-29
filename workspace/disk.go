package workspace

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/kunalgoesbyken/gostman/atomicfile"
)

const (
	temporaryPattern = ".gostman-*.tmp"
	filePermissions  = 0644
	dirPermissions   = 0755
)

type disk struct {
	root    string
	touched func(path string)
}

func (d disk) touch(paths ...string) {
	if d.touched == nil {
		return
	}
	for _, path := range paths {
		d.touched(path)
	}
}

func (d disk) requirePlainDirectories(relative string) error {
	current := d.root
	for _, name := range strings.Split(relative, "/") {
		current = filepath.Join(current, name)
		info, err := os.Lstat(current)
		if err != nil {
			return err
		}
		if info.Mode().Type() != fs.ModeDir {
			return fmt.Errorf("%s is a link or special file, so nothing inside it is read or written", current)
		}
	}
	return nil
}

func (d disk) resolve(relative string) (string, error) {
	if relative == "" {
		return d.root, nil
	}
	if !filepath.IsLocal(filepath.FromSlash(relative)) {
		return "", fmt.Errorf("%q is not a path inside the workspace folder", relative)
	}
	if parent := parentOf(path.Clean(relative)); parent != "" {
		if err := d.requirePlainDirectories(parent); err != nil {
			return "", err
		}
	}
	return filepath.Join(d.root, filepath.FromSlash(relative)), nil
}

func (d disk) list(relative string) ([]fs.DirEntry, error) {
	directory, err := d.resolve(relative)
	if err != nil {
		return nil, err
	}
	if relative != "" {
		if err := d.requirePlainDirectories(relative); err != nil {
			return nil, err
		}
	}
	return os.ReadDir(directory)
}

func (d disk) read(relative string) ([]byte, error) {
	target, err := d.resolve(relative)
	if err != nil {
		return nil, err
	}
	info, err := os.Lstat(target)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fmt.Errorf("%s is not a regular file", relative)
	}
	return os.ReadFile(target)
}

func (d disk) readListed(relative string) ([]byte, error) {
	return os.ReadFile(filepath.Join(d.root, filepath.FromSlash(relative)))
}

func (d disk) listWalked(relative string) ([]fs.DirEntry, error) {
	return os.ReadDir(filepath.Join(d.root, filepath.FromSlash(relative)))
}

func (d disk) readWalked(relative string) ([]byte, error) {
	target := filepath.Join(d.root, filepath.FromSlash(relative))
	info, err := os.Lstat(target)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fmt.Errorf("%s is not a regular file", relative)
	}
	return os.ReadFile(target)
}

func (d disk) exists(relative string) bool {
	target, err := d.resolve(relative)
	if err != nil {
		return true
	}
	_, err = os.Lstat(target)
	return !errors.Is(err, fs.ErrNotExist)
}

func (d disk) isFile(relative string) bool {
	target, err := d.resolve(relative)
	if err != nil {
		return false
	}
	info, err := os.Lstat(target)
	return err == nil && info.Mode().IsRegular()
}

func (d disk) requireWorkspace() error {
	if hasManifest(d.root) {
		return nil
	}
	return fmt.Errorf("%w: %s", ErrUnreachable, d.root)
}

func (d disk) write(relative string, content []byte) error {
	if err := d.requireWorkspace(); err != nil {
		return err
	}
	return d.put(relative, content)
}

func (d disk) put(relative string, content []byte) error {
	target, err := d.resolve(relative)
	if err != nil {
		return err
	}
	if err := atomicfile.Write(target, content, atomicfile.Options{Mode: filePermissions, Pattern: temporaryPattern, Sync: true}); err != nil {
		return err
	}
	d.touch(target)
	return nil
}

func (d disk) move(from, to string) error {
	if err := d.requireWorkspace(); err != nil {
		return err
	}
	source, err := d.resolve(from)
	if err != nil {
		return err
	}
	target, err := d.resolve(to)
	if err != nil {
		return err
	}
	if err := os.Rename(source, target); err != nil {
		return err
	}
	d.touch(source, target)
	return nil
}

func (d disk) remove(relative string) error {
	if err := d.requireWorkspace(); err != nil {
		return err
	}
	target, err := d.resolve(relative)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := os.Remove(target); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	d.touch(target)
	return nil
}

func (d disk) makeDirectory(relative string) error {
	if err := d.requireWorkspace(); err != nil {
		return err
	}
	target, err := d.resolve(relative)
	if err != nil {
		return err
	}
	return os.MkdirAll(target, dirPermissions)
}

func joinPath(directory, name string) string {
	return path.Join(directory, name)
}

func parentOf(relative string) string {
	directory := path.Dir(relative)
	if directory == "." {
		return ""
	}
	return directory
}

func isWithin(relative, directory string) bool {
	return relative == directory || strings.HasPrefix(relative, directory+"/")
}

func rebase(relative, from, to string) string {
	if !isWithin(relative, from) {
		return relative
	}
	return to + strings.TrimPrefix(relative, from)
}
