package git

import (
	"errors"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/kunalgoesbyken/gostman/gitutil"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/collection"
)

func (g *Git) GitDiff(path string, staged bool, untracked bool) (gitutil.Diff, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return gitutil.Diff{}, err
	}
	return repo.Diff(path, staged, untracked)
}

func (g *Git) GitStage(paths []string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.Stage(paths)
}

func (g *Git) GitStageAll() error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.StageAll()
}

func (g *Git) GitUnstage(paths []string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.Unstage(paths)
}

func (g *Git) GitDiscard(path string, untracked bool) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if err := repo.Discard(path, untracked); err != nil {
		return err
	}
	return g.reloadFiles()
}

func (g *Git) GitCommit(message string, stageAll bool) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if stageAll {
		if err := repo.StageAll(); err != nil {
			return err
		}
	}
	_, err = repo.Commit(message)
	return err
}

func (g *Git) GitFetch() (string, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return "", err
	}
	return repo.Fetch()
}

func (g *Git) GitPull() (string, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return "", err
	}
	out, pullErr := repo.Pull()
	if reloadErr := g.reloadFiles(); pullErr == nil {
		pullErr = reloadErr
	}
	return out, pullErr
}

func (g *Git) GitPush() (string, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return "", err
	}
	return repo.Push()
}

func (g *Git) GitBranches() ([]gitutil.Branch, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return nil, err
	}
	return repo.Branches()
}

func (g *Git) GitCreateBranch(name string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.CreateBranch(name)
}

func (g *Git) GitSwitchBranch(name string, remote bool) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if err := repo.Switch(name, remote); err != nil {
		return err
	}
	return g.reloadFiles()
}

func (g *Git) GitDeleteBranch(name string, force bool) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.DeleteBranch(name, force)
}

func (g *Git) GitStashes() ([]gitutil.Stash, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return nil, err
	}
	return repo.Stashes()
}

func (g *Git) GitStashSave(message string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if err := repo.StashSave(message); err != nil {
		return err
	}
	return g.reloadFiles()
}

func (g *Git) GitStashAction(action string, index int) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	stashErr := repo.StashAction(action, index)
	if reloadErr := g.reloadFiles(); stashErr == nil {
		stashErr = reloadErr
	}
	return stashErr
}

func (g *Git) GitLog(path string) ([]gitutil.Commit, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return nil, err
	}
	return repo.Log(path)
}

func (g *Git) GitVersion(hash string, path string) (gitutil.Version, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return gitutil.Version{}, err
	}
	return repo.Version(hash, path)
}

func (g *Git) GitRestoreVersion(hash string, path string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if err := repo.RestoreVersion(hash, path); err != nil {
		return err
	}
	return g.reloadFiles()
}

func (g *Git) GitConflict(path string) (gitutil.Conflict, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return gitutil.Conflict{}, err
	}
	return repo.Conflict(path)
}

func (g *Git) GitResolve(path string, content string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if err := repo.Resolve(path, content); err != nil {
		return err
	}
	return g.reloadFiles()
}

func (g *Git) GitAbortMerge() error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	if err := repo.AbortMerge(); err != nil {
		return err
	}
	return g.reloadFiles()
}

func (g *Git) GitInit() error {
	root, restricted, err := g.gitRoot()
	if err != nil {
		return err
	}
	if !gitutil.Installed() {
		return gitutil.ErrNotInstalled
	}
	return gitutil.Repo{Dir: root, Restricted: restricted}.Init()
}

func (g *Git) GitClone(url string, parent string) (collection.WorkspaceStatus, error) {
	if strings.TrimSpace(parent) == "" {
		return collection.WorkspaceStatus{}, errors.New(collection.NoFolderChosen)
	}
	parent, err := filepath.Abs(parent)
	if err != nil {
		return collection.WorkspaceStatus{}, err
	}
	destination, err := gitutil.Clone(url, parent, gitutil.RepoName(url))
	if err != nil {
		return collection.WorkspaceStatus{}, err
	}
	folder, err := collection.Reopen(destination)
	if err != nil {
		return collection.WorkspaceStatus{}, fmt.Errorf(notGostmanClone, destination)
	}
	return g.coll.Activate(folder)
}

func (g *Git) GitAddRemote(name string, url string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.AddRemote(name, url)
}

func (g *Git) GitSetRemoteURL(name string, url string) error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	return repo.SetRemoteURL(name, url)
}

func (g *Git) GitCreateRepository(name string, private bool) (string, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return "", err
	}
	name = strings.TrimSpace(name)
	if err := gitutil.ValidRepositoryName(name); err != nil {
		return "", err
	}
	if gitutil.GitHubCLIInstalled() {
		return repo.CreateGitHubRepository(name, private)
	}
	wailsruntime.BrowserOpenURL(g.core.Context(), gitutil.NewRepositoryURL(name, private))
	return "", nil
}

func (g *Git) GitBranchChanges() (gitutil.BranchChanges, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return gitutil.BranchChanges{}, err
	}
	return repo.BranchChanges()
}

func (g *Git) GitOpenPullRequest() error {
	repo, err := g.currentRepo()
	if err != nil {
		return err
	}
	target, err := repo.PullRequestURL()
	if err != nil {
		return err
	}
	wailsruntime.BrowserOpenURL(g.core.Context(), target)
	return nil
}

func (g *Git) GitIdentity() (gitutil.Identity, error) {
	repo, err := g.currentRepo()
	if err != nil {
		return gitutil.Identity{}, err
	}
	return repo.Identity(), nil
}

func (g *Git) GitLastChange(kind string, id string) (gitutil.LastChange, error) {
	folder, err := g.commentFolder()
	if err != nil {
		return gitutil.LastChange{}, err
	}
	file, found := folder.FilePath(kind, id)
	if !found {
		return gitutil.LastChange{}, errors.New(noSuchFile)
	}
	repo, err := g.currentRepo()
	if err != nil {
		return gitutil.LastChange{}, err
	}
	return repo.LastChange(file)
}
