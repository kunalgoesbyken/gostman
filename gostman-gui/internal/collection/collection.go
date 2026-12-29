package collection

import (
	"sync"

	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/core"
	"gostman-gui/internal/secretstore"
)

type Collection struct {
	core  *core.Core
	vault *secretstore.Store
	watch *diskWatcher

	mu    sync.RWMutex
	store collectionStore

	reuseQuestion func(root string, others []string) bool
	moveQuestion  func(from, to string) bool
}

func New(app *core.Core, vault *secretstore.Store) *Collection {
	appdata.SetAnnouncer(app.Announce)
	c := &Collection{core: app, vault: vault, store: appDataStore{}, watch: &diskWatcher{}}
	c.watch.folder = c.OpenFolder
	return c
}

func (c *Collection) active() collectionStore {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.store
}

func (c *Collection) use(store collectionStore) {
	if opened, isFolder := store.(folderStore); isFolder {
		opened.folder.Observe(c.watch.touched)
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.store = store
}

func (c *Collection) ready() (collectionStore, error) {
	if err := c.core.AwaitReady(); err != nil {
		return nil, err
	}
	return c.active(), nil
}

func (c *Collection) OpenFolder() *workspace.Workspace {
	if store, isFolder := c.active().(folderStore); isFolder {
		return store.folder
	}
	return nil
}
