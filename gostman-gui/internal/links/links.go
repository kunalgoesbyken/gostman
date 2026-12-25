package links

import (
	"github.com/kunalgoesbyken/gostman/deeplink"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
)

type Inbox struct {
	core  *core.Core
	coll  *collection.Collection
	links inbox[OpenLink]
	paths inbox[OpenPath]
}

func NewInbox(app *core.Core, coll *collection.Collection) *Inbox {
	return &Inbox{core: app, coll: coll}
}

type Links struct {
	inbox *Inbox
}

func NewLinks(inbox *Inbox) *Links {
	return &Links{inbox: inbox}
}

func (l *Links) TakeOpenLinks() []OpenLink {
	return l.inbox.links.take()
}

func (l *Links) FetchLink(address string) deeplink.Reply {
	return deeplink.Fetch(l.inbox.core.Context(), address, deeplink.MaxBytes)
}

func (l *Links) TakeOpenPaths() []OpenPath {
	return l.inbox.paths.take()
}

func (l *Links) RequestIdAt(path string) string {
	folder := l.inbox.coll.OpenFolder()
	if folder == nil {
		return ""
	}
	id, _ := folder.RequestIdAt(absolutePath(path, ""))
	return id
}
