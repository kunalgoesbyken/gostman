package openapi

import (
	"context"
	"fmt"
	"os"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/engine/lru"
)

const (
	cachedDocuments     = 4
	cachedDocumentBytes = 2 << 20
	cachedDocumentLife  = 30 * time.Second
)

type documentKey struct {
	identity     string
	allowFiles   bool
	root         string
	maxBytes     int64
	maxRefs      int
	network      *engine.Network
	blockPrivate bool
}

type cachedDocument struct {
	mu     sync.Mutex
	doc    *Document
	loaded time.Time
	remote bool
}

var documents = struct {
	sync.Mutex
	known *lru.Cache[documentKey, *cachedDocument]
}{known: lru.New[documentKey, *cachedDocument](cachedDocuments, nil)}

func identityOf(source Source, opt Options) (string, bool) {
	switch {
	case source.Text != "":
		return "text:" + digest([]byte(source.Text)), true
	case source.URL != "":
		return "url:" + source.URL, true
	case source.Path != "" && opt.AllowFiles:
		info, err := os.Stat(source.Path)
		if err != nil {
			return "", false
		}
		return fmt.Sprintf("file:%s:%d:%d", source.Path, info.ModTime().UnixNano(), info.Size()), true
	}
	return "", false
}

func (c *cachedDocument) expired(now time.Time) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return (c.remote || c.doc.l.fetched > 0) && now.Sub(c.loaded) >= cachedDocumentLife
}

func (c *cachedDocument) use(ctx context.Context, opt Options) (*Document, func()) {
	c.mu.Lock()
	c.doc.l.ctx, c.doc.l.opt = ctx, opt.withAllowance()
	return c.doc, func() {
		c.doc.l.ctx = nil
		c.mu.Unlock()
	}
}

func keyOf(source Source, opt Options) (documentKey, bool) {
	identity, cacheable := identityOf(source, opt)
	return documentKey{identity, opt.AllowFiles, opt.Root, opt.MaxBytes, opt.MaxRefs, opt.Policy.Network, opt.Policy.BlockPrivate}, cacheable
}

func forgetOutdated(source Source, opt Options, hash string) {
	key, cacheable := keyOf(source, opt)
	if !cacheable {
		return
	}
	documents.Lock()
	defer documents.Unlock()
	if entry, found := documents.known.Get(key); found && entry.doc.Hash != hash {
		documents.known.Delete(key)
	}
}

func loadShared(ctx context.Context, source Source, opt Options, fresh bool) (*Document, func(), error) {
	key, cacheable := keyOf(source, opt)
	if !cacheable {
		doc, err := Load(ctx, source, opt)
		return doc, func() {}, err
	}
	documents.Lock()
	entry, found := documents.known.Get(key)
	documents.Unlock()
	if found && !fresh && !entry.expired(time.Now()) {
		doc, release := entry.use(ctx, opt)
		return doc, release, nil
	}
	doc, err := Load(ctx, source, opt)
	if err != nil || doc.size > cachedDocumentBytes {
		return doc, func() {}, err
	}
	entry = &cachedDocument{doc: doc, loaded: time.Now(), remote: source.URL != ""}
	documents.Lock()
	documents.known.Put(key, entry)
	documents.Unlock()
	shared, release := entry.use(ctx, opt)
	return shared, release, nil
}
