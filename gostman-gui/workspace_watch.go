package main

import (
	"io/fs"
	"log"
	"maps"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/workspace"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	diskChangedEvent = "workspace:changed"
	diskPollInterval = 2 * time.Second
	hiddenPrefix     = "."
	reloadFailedLog  = "the workspace folder changed on disk but could not be reloaded: %v"
)

var watchedExtensions = []string{".yaml", ".yml", ".json"}

type fileStamp struct {
	size     int64
	modified int64
}

type folderSnapshot map[string]fileStamp

type diskWatcher struct {
	mu        sync.Mutex
	root      string
	baseline  folderSnapshot
	candidate folderSnapshot
	paused    func() bool
}

var diskWatch = &diskWatcher{}

func isWatchedFile(name string) bool {
	return slices.Contains(watchedExtensions, strings.ToLower(filepath.Ext(name))) || name == workspace.DotEnvName
}

func isSkipped(path, root, name string) bool {
	return path != root && strings.HasPrefix(name, hiddenPrefix) && name != workspace.DotEnvName
}

func snapshotFolder(root string) folderSnapshot {
	return snapshotTree(root, root)
}

func isInsideSkipped(root, path string) bool {
	if path == root {
		return false
	}
	relative, err := filepath.Rel(root, filepath.Dir(path))
	if err != nil || relative == "." {
		return false
	}
	for _, name := range strings.Split(relative, string(filepath.Separator)) {
		if isSkipped(path, root, name) {
			return true
		}
	}
	return false
}

func snapshotTree(root, start string) folderSnapshot {
	snapshot := folderSnapshot{}
	if isInsideSkipped(root, start) {
		return snapshot
	}
	filepath.WalkDir(start, func(path string, entry fs.DirEntry, err error) error {
		switch {
		case err != nil:
			return nil
		case isSkipped(path, root, entry.Name()) && entry.IsDir():
			return filepath.SkipDir
		case isSkipped(path, root, entry.Name()) || !entry.Type().IsRegular() || !isWatchedFile(entry.Name()):
			return nil
		}
		if info, err := entry.Info(); err == nil {
			snapshot[path] = fileStamp{size: info.Size(), modified: info.ModTime().UnixNano()}
		}
		return nil
	})
	return snapshot
}

func (w *diskWatcher) settled(root string, current folderSnapshot) bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	switch {
	case root != w.root:
		w.root, w.baseline, w.candidate = root, current, nil
		return false
	case maps.Equal(current, w.baseline):
		w.candidate = nil
		return false
	case w.candidate == nil || !maps.Equal(current, w.candidate):
		w.candidate = current
		return false
	}
	w.baseline, w.candidate = current, nil
	return true
}

func (w *diskWatcher) forget() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.root, w.baseline, w.candidate = "", nil, nil
}

func isWithinFolder(root, path string) bool {
	return path == root || strings.HasPrefix(path, root+string(filepath.Separator))
}

func (snapshot folderSnapshot) restamp(root, path string) {
	for known := range snapshot {
		if isWithinFolder(path, known) {
			delete(snapshot, known)
		}
	}
	maps.Copy(snapshot, snapshotTree(root, path))
}

func (w *diskWatcher) touched(path string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.root == "" || !isWithinFolder(w.root, path) {
		return
	}
	w.baseline.restamp(w.root, path)
	if w.candidate != nil {
		w.candidate.restamp(w.root, path)
	}
}

func (w *diskWatcher) isPaused() bool {
	defer func() { _ = recover() }()
	return w.paused != nil && w.paused()
}

func (w *diskWatcher) poll() bool {
	folder := openFolder()
	if folder == nil {
		w.forget()
		return false
	}
	if w.isPaused() {
		return false
	}
	if !w.settled(folder.Root(), snapshotFolder(folder.Root())) {
		return false
	}
	if err := folder.Reload(); err != nil {
		log.Printf(reloadFailedLog, err)
		return false
	}
	return true
}

func (w *diskWatcher) watch(onChange func()) {
	for range time.Tick(diskPollInterval) {
		if w.poll() {
			onChange()
		}
	}
}

func (a *App) announceDiskChange() {
	wailsruntime.EventsEmit(a.context(), diskChangedEvent)
}
