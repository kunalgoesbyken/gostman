package git

import (
	"errors"

	"github.com/kunalgoesbyken/gostman/gitutil"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
)

type Git struct {
	core *core.Core
	coll *collection.Collection
}

func New(app *core.Core, coll *collection.Collection) *Git {
	return &Git{core: app, coll: coll}
}

const (
	noFolderOpen    = "open a folder first: Git works on folder workspaces"
	notARepository  = "this folder is not a Git repository yet"
	noSuchFile      = "that item is not saved in this folder"
	notGostmanClone = "the repository was cloned to %s, but it is not a Gostman workspace. Open that folder directly if it should become one"
)

func (g *Git) gitRoot() (string, bool, error) {
	folder := g.coll.OpenFolder()
	if folder == nil {
		return "", false, errors.New(noFolderOpen)
	}
	trusted, err := collection.FolderTrust(folder.Root())
	if err != nil {
		return "", false, err
	}
	return folder.Root(), !trusted, nil
}

func (g *Git) currentRepo() (gitutil.Repo, error) {
	root, restricted, err := g.gitRoot()
	if err != nil {
		return gitutil.Repo{}, err
	}
	if !gitutil.Installed() {
		return gitutil.Repo{}, gitutil.ErrNotInstalled
	}
	repo, err := gitutil.Open(root, restricted)
	if errors.Is(err, gitutil.ErrUnchecked) {
		return gitutil.Repo{}, err
	}
	if err != nil {
		return gitutil.Repo{}, errors.New(notARepository)
	}
	return repo, nil
}

func (g *Git) reloadFiles() error {
	if folder := g.coll.OpenFolder(); folder != nil {
		return folder.Reload()
	}
	return nil
}
