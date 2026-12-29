package git

import "github.com/kunalgoesbyken/gostman/gitutil"

type GitState struct {
	Installed   bool             `json:"installed"`
	InstallHint string           `json:"installHint"`
	HasFolder   bool             `json:"hasFolder"`
	IsRepo      bool             `json:"isRepo"`
	Problem     string           `json:"problem"`
	Restricted  bool             `json:"restricted"`
	Root        string           `json:"root"`
	Scope       string           `json:"scope"`
	Branch      string           `json:"branch"`
	Detached    bool             `json:"detached"`
	Upstream    string           `json:"upstream"`
	Ahead       int              `json:"ahead"`
	Behind      int              `json:"behind"`
	Merging     bool             `json:"merging"`
	HasCommits  bool             `json:"hasCommits"`
	Changes     []gitutil.Change `json:"changes"`
	Remotes     []gitutil.Remote `json:"remotes"`
	GitHubCLI   bool             `json:"githubCli"`
}

func (g *Git) GitState() (GitState, error) {
	state := GitState{GitHubCLI: gitutil.GitHubCLIInstalled(), Installed: gitutil.Installed(), InstallHint: gitutil.ErrNotInstalled.Error(), Changes: []gitutil.Change{}, Remotes: []gitutil.Remote{}}
	root, restricted, err := g.gitRoot()
	if err != nil {
		return state, nil
	}
	state.HasFolder, state.Restricted, state.Root = true, restricted, root
	if !state.Installed {
		return state, nil
	}
	repo, err := gitutil.Open(root, restricted)
	if err != nil {
		if gitutil.HasGitEntry(root) {
			state.Problem = err.Error()
		}
		return state, nil
	}
	state.Scope = repo.Scope
	status, err := repo.Status()
	if err != nil {
		state.Problem = err.Error()
		return state, nil
	}
	repo.Summaries(status.Changes)
	state.IsRepo = true
	state.Branch, state.Detached, state.Upstream = status.Branch, status.Detached, status.Upstream
	state.Ahead, state.Behind, state.Merging, state.Changes = status.Ahead, status.Behind, status.Merging, status.Changes
	state.HasCommits = repo.HasCommits()
	if remotes, remoteErr := repo.Remotes(); remoteErr == nil {
		state.Remotes = remotes
	}
	return state, nil
}
