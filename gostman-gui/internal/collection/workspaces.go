package collection

import (
	"errors"
	"fmt"
	"strings"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	pickFolderTitle = "Choose a folder for the collection"
	NestedWorkspace = "gostman"
	foreignFolder   = "this folder and its gostman folder already have files that are not a Gostman workspace; choose an empty folder or one that holds a workspace"
	occupiedFolder  = "this folder and its gostman folder already have files; choose an empty folder to save the collection to"
	nestedNotice    = "%s already holds other files, so the collection is kept in its %s folder."
	missingFolder   = "this folder no longer exists"
	notWorkspace    = "that folder is not a Gostman workspace"
	differentFolder = "that folder is a different workspace: its id does not match the one that was open"
	listedFolder    = "that folder is already in your workspace list; open it from there"
	folderIsBack    = "the folder is back at its old place, so nothing was changed"
	notConfirmed    = "nothing was changed"
	NoFolderChosen  = "choose a folder first"
	fallbackNotice  = "The folder %s could not be opened: %v. The collection saved on this computer is shown instead."
	untrustedFiles  = "this folder is not trusted yet, so its requests cannot read files; trust the folder first"
	trustDeclined   = "trust was not granted"
	trustTitle      = "Trust this folder?"
	trustMessage    = "Trusting %s lets its requests and scripts read files on this computer, start programs and open raw network connections. Only trust a folder from a source you know."

	renamedEnvironment = "The environment %q of %q is saved as %q, because a folder workspace keeps one list of environments and another one has the same name."
)

type Workspaces struct {
	c *Collection
}

func NewWorkspaces(c *Collection) *Workspaces {
	return &Workspaces{c: c}
}

func (w *Workspaces) WorkspaceStatus() (WorkspaceStatus, error) {
	if err := w.c.core.AwaitReady(); err != nil {
		return WorkspaceStatus{}, err
	}
	return w.c.readStatus()
}

func (w *Workspaces) TakeNotice() string {
	return w.c.core.TakeNotice()
}

func (w *Workspaces) PickWorkspaceFolder(title string) (string, error) {
	if strings.TrimSpace(title) == "" {
		title = pickFolderTitle
	}
	return wailsruntime.OpenDirectoryDialog(w.c.core.Context(), wailsruntime.OpenDialogOptions{Title: title, CanCreateDirectories: true})
}

func (w *Workspaces) OpenWorkspace(path string) (WorkspaceStatus, error) {
	chosen, err := chosenFolder(path)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	folder, err := w.c.openOrCreate(chosen)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	return w.c.Activate(folder)
}

func (w *Workspaces) confirmTrust(root string) (bool, error) {
	return w.c.core.Agrees(trustTitle, fmt.Sprintf(trustMessage, root))
}

func (w *Workspaces) TrustWorkspace() error {
	store, isFolder := w.c.active().(folderStore)
	if !isFolder || TrustedFolder(store.folder.Root()) {
		return nil
	}
	confirmed, err := w.confirmTrust(store.folder.Root())
	if err != nil {
		return err
	}
	if !confirmed {
		return errors.New(trustDeclined)
	}
	return store.remember(trust)
}

func (w *Workspaces) CloseWorkspace() (WorkspaceStatus, error) {
	if err := mutateWorkspaceState(func(state *workspaceState) { state.Current = "" }); err != nil {
		return WorkspaceStatus{}, err
	}
	w.c.use(appDataStore{})
	return w.c.currentStatus()
}

func (w *Workspaces) ReloadWorkspace() (WorkspaceStatus, error) {
	if folder := w.c.OpenFolder(); folder != nil {
		if err := folder.Reload(); err != nil {
			return WorkspaceStatus{}, err
		}
	}
	return w.c.currentStatus()
}
