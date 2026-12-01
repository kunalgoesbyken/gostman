package gitutil

import (
	"errors"
	"strings"
)

const branchLimit = 500

var defaultBranches = []string{"main", "master"}

type BranchChanges struct {
	Base    string   `json:"base"`
	Changes []Change `json:"changes"`
	More    int      `json:"more"`
}

func (r Repo) baseRef() (string, error) {
	var candidates []string
	if remote, err := r.firstRemote(); err == nil {
		if out, headErr := r.run("symbolic-ref", "--quiet", "--short", "refs/remotes/"+remote+"/HEAD"); headErr == nil {
			candidates = append(candidates, strings.TrimSpace(out))
		}
		for _, name := range defaultBranches {
			candidates = append(candidates, remote+"/"+name)
		}
	}
	candidates = append(candidates, defaultBranches...)
	for _, name := range candidates {
		if ValidRef(name) != nil {
			continue
		}
		if _, err := r.run("rev-parse", "--verify", "--quiet", name+"^{commit}"); err == nil {
			return name, nil
		}
	}
	return "", errors.New("no main or master branch was found to compare this branch with")
}

func (r Repo) nameStatus(extra ...string) ([]Change, error) {
	out, err := r.run(r.scoped(append([]string{"diff", "--name-status", "-z", "-M", "--no-ext-diff"}, extra...)...)...)
	if err != nil {
		return nil, err
	}
	parts := strings.Split(out, "\x00")
	var changes []Change
	for index := 0; index < len(parts)-1; index++ {
		status := parts[index]
		if status == "" {
			continue
		}
		change := Change{Index: status[:1], Worktree: "."}
		if (status[0] == 'R' || status[0] == 'C') && index+2 < len(parts) {
			change.OrigPath, change.Path = parts[index+1], parts[index+2]
			index += 2
		} else {
			change.Path = parts[index+1]
			index++
		}
		change.Kind = kindOf(r.inScope(change.Path))
		changes = append(changes, change)
	}
	return changes, nil
}

func (r Repo) BranchChanges() (BranchChanges, error) {
	base, err := r.baseRef()
	if err != nil {
		return BranchChanges{}, err
	}
	out, err := r.run("merge-base", base, "HEAD")
	if err != nil {
		return BranchChanges{}, err
	}
	fork := strings.TrimSpace(out)
	changes, err := r.nameStatus(fork, "HEAD")
	if err != nil {
		return BranchChanges{}, err
	}
	result := BranchChanges{Base: base, Changes: changes}
	if len(changes) > branchLimit {
		result.Changes, result.More = changes[:branchLimit], len(changes)-branchLimit
	}
	for index := range result.Changes {
		change := &result.Changes[index]
		if change.Kind == KindOther {
			continue
		}
		var before, after []byte
		if change.Index != "A" {
			before = r.object(fork + ":" + firstNonEmpty(change.OrigPath, change.Path))
		}
		if change.Index != "D" {
			after = r.object("HEAD:" + change.Path)
		}
		if len(before) > reviewLimit || len(after) > reviewLimit {
			continue
		}
		if found := examine(r.inScope(change.Path), before, after, false); found != nil {
			change.Review = found.review
		}
	}
	return result, nil
}
