package collection

import (
	"crypto/sha256"
	"io/fs"
	"log"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/workspace"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	diskChangedEvent  = "workspace:changed"
	reachChangedEvent = "workspace:reach"
	diskPollInterval  = 2 * time.Second
	hiddenPrefix      = "."
	lostAfterPolls    = 2
	reloadFailedLog   = "the workspace folder changed on disk but could not be reloaded: %v"
)

var watchedExtensions = []string{".yaml", ".yml", ".json"}

type fileStamp struct {
	size     int64
	modified int64
}

type folderSnapshot map[string]fileStamp

type contentDigest struct {
	stamp fileStamp
	sum   [sha256.Size]byte
}

type folderDigests map[string]contentDigest

type diskWatcher struct {
	mu        sync.Mutex
	root      string
	baseline  folderSnapshot
	candidate folderSnapshot
	paused    func() bool
	reach     func()
	folder    func() *workspace.Workspace
	lost      bool
	missed    int
	digests   folderDigests
	away      bool
}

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
		w.root, w.baseline, w.candidate = root, maps.Clone(current), nil
		return false
	case maps.Equal(current, w.baseline):
		w.candidate = nil
		return false
	case w.candidate == nil || !maps.Equal(current, w.candidate):
		w.candidate = current
		return false
	}
	w.baseline, w.candidate = maps.Clone(current), nil
	return true
}

func digestFolder(root string, snapshot folderSnapshot, known folderDigests) folderDigests {
	digests := folderDigests{}
	for path, stamp := range snapshot {
		relative, err := filepath.Rel(root, path)
		if err != nil {
			continue
		}
		if cached, ok := known[relative]; ok && cached.stamp == stamp {
			digests[relative] = cached
			continue
		}
		if content, err := os.ReadFile(path); err == nil {
			digests[relative] = contentDigest{stamp: stamp, sum: sha256.Sum256(content)}
		}
	}
	return digests
}

func sameContent(a, b folderDigests) bool {
	return maps.EqualFunc(a, b, func(x, y contentDigest) bool { return x.sum == y.sum })
}

func (w *diskWatcher) remember(root string, current folderSnapshot) {
	w.mu.Lock()
	if root != w.root || !maps.Equal(current, w.baseline) {
		w.mu.Unlock()
		return
	}
	known := w.digests
	w.mu.Unlock()
	digests := digestFolder(root, current, known)
	w.mu.Lock()
	defer w.mu.Unlock()
	if root == w.root {
		w.digests = digests
	}
}

func (w *diskWatcher) compareAway(root string) {
	w.mu.Lock()
	known := w.digests
	w.mu.Unlock()
	changed := known == nil || !sameContent(known, digestFolder(root, snapshotFolder(root), nil))
	w.mu.Lock()
	defer w.mu.Unlock()
	w.away = changed
}

func (w *diskWatcher) changedWhileAway() bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.away
}

func (w *diskWatcher) forget() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.root, w.baseline, w.candidate, w.lost, w.missed, w.digests = "", nil, nil, false, 0, nil
}

func (w *diskWatcher) missedLong() bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.missed++
	return w.missed >= lostAfterPolls
}

func (w *diskWatcher) found() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.missed = 0
}

func (w *diskWatcher) setLost(lost bool) bool {
	w.mu.Lock()
	defer w.mu.Unlock()
	changed := w.lost != lost
	w.lost = lost
	return changed
}

func (w *diskWatcher) announceReach() {
	if w.reach != nil {
		w.reach()
	}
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
	folder := w.folder()
	if folder == nil {
		w.forget()
		return false
	}
	if !folder.Reachable() {
		if w.missedLong() && w.setLost(true) {
			w.announceReach()
		}
		return false
	}
	w.found()
	if w.setLost(false) {
		w.compareAway(folder.Root())
		if err := folder.Reload(); err != nil {
			log.Printf(reloadFailedLog, err)
		}
		w.forget()
		w.announceReach()
		return false
	}
	if w.isPaused() {
		return false
	}
	current := snapshotFolder(folder.Root())
	if !w.settled(folder.Root(), current) {
		w.remember(folder.Root(), current)
		return false
	}
	if err := folder.Reload(); err != nil {
		log.Printf(reloadFailedLog, err)
		return false
	}
	w.remember(folder.Root(), current)
	return true
}

func (w *diskWatcher) watch(onChange func()) {
	for range time.Tick(diskPollInterval) {
		if w.poll() {
			onChange()
		}
	}
}

func (c *Collection) Start() {
	ctx := c.core.Context()
	c.watch.paused = func() bool { return wailsruntime.WindowIsMinimised(ctx) }
	c.watch.reach = c.announceReachChange
	c.reuseQuestion = c.askToReuseSecrets
	c.moveQuestion = c.askIfMoved
	go c.watch.watch(c.announceDiskChange)
}

func (c *Collection) announceDiskChange() {
	wailsruntime.EventsEmit(c.core.Context(), diskChangedEvent)
}

func (c *Collection) announceReachChange() {
	wailsruntime.EventsEmit(c.core.Context(), reachChangedEvent)
}

func (w *Workspaces) DiskChangedWhileAway() bool {
	return w.c.watch.changedWhileAway()
}
