package workspace

const (
	shownFolder      = "folder"
	shownEnvironment = "environment"
	shownFlow        = "flow"
	shownSpec        = "spec"
)

type shownSet map[string]bool

func shownKey(kind, id string) string {
	return kind + "/" + id
}

func (w *Workspace) markShown(kind, id string) {
	if w.shown == nil {
		w.shown = shownSet{}
	}
	w.shown[shownKey(kind, id)] = true
}

func (w *Workspace) forgetShown(kind, id string) {
	delete(w.shown, shownKey(kind, id))
}

func (w *Workspace) rememberShown(collection Collection) {
	w.shown = shownSet{}
	for _, folder := range collection.Folders {
		w.markShown(shownFolder, folder.Id)
	}
	for _, environment := range collection.Environments {
		w.markShown(shownEnvironment, environment.Id)
	}
	for _, flow := range collection.Flows {
		w.markShown(shownFlow, flow.Id)
	}
	for _, spec := range collection.Specs {
		w.markShown(shownSpec, spec.Id)
	}
}

func keepUnseen[V any](w *Workspace, kind string, held map[string]V, kept map[string]bool) {
	for id := range held {
		if !w.shown[shownKey(kind, id)] {
			kept[id] = true
		}
	}
}

func retireUnkept[V any](w *Workspace, kind string, held map[string]V, kept map[string]bool, pathOf func(id string, entry V) string) error {
	keepUnseen(w, kind, held, kept)
	for id, entry := range held {
		if kept[id] {
			continue
		}
		if err := w.disk.remove(pathOf(id, entry)); err != nil {
			return err
		}
		delete(held, id)
		w.forgetShown(kind, id)
	}
	return nil
}

func (w *Workspace) beginListing() func() {
	w.listings = map[string]map[string]bool{}
	return func() { w.listings, w.orders = nil, nil }
}
