package gitutil

import (
	"context"
	"path"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	lastChangeTimeout = 8 * time.Second
	lastChangeFormat  = "--format=%H%x1f%h%x1f%an%x1f%ae%x1f%aI%x1f%s"
	lastChangeFields  = 6
	ignoreProbeName   = "probe"
)

type LastChange struct {
	Found       bool   `json:"found"`
	Uncommitted bool   `json:"uncommitted"`
	Path        string `json:"path"`
	Hash        string `json:"hash"`
	Short       string `json:"short"`
	Author      string `json:"author"`
	Email       string `json:"email"`
	Date        string `json:"date"`
	Subject     string `json:"subject"`
}

type Identity struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

func (r Repo) RepoPath(file string) string {
	if r.Scope == "" {
		return file
	}
	return r.Scope + "/" + file
}

func (r Repo) runShort(args ...string) (string, error) {
	return r.exec(context.Background(), lastChangeTimeout, nil, append(r.hardening(), args...)...)
}

func (r Repo) LastChange(file string) (LastChange, error) {
	clean, err := r.path(r.RepoPath(file))
	if err != nil {
		return LastChange{}, err
	}
	found := LastChange{Path: clean}
	status, err := r.runShort("status", "--porcelain", "-z", "--untracked-files=all", "--", clean)
	if err != nil {
		return LastChange{}, err
	}
	found.Uncommitted = status != ""
	if !r.HasCommits() {
		return found, nil
	}
	out, err := r.runShort("log", "-1", "--no-color", lastChangeFormat, "--", clean)
	if err != nil {
		return LastChange{}, err
	}
	fields := strings.Split(strings.TrimRight(out, "\r\n"), "\x1f")
	if len(fields) != lastChangeFields {
		return found, nil
	}
	found.Found, found.Hash, found.Short, found.Author, found.Email, found.Date, found.Subject = true, fields[0], fields[1], fields[2], fields[3], fields[4], fields[5]
	return found, nil
}

func (r Repo) Identity() Identity {
	read := func(key string) string {
		out, err := r.run("config", "--get", key)
		if err != nil {
			return ""
		}
		return strings.TrimSpace(out)
	}
	return Identity{Name: read("user.name"), Email: read("user.email")}
}

func (r Repo) CommentsIgnored() bool {
	probe := path.Join(workspace.CommentsDirectory, ignoreProbeName, ignoreProbeName+".yaml")
	_, err := r.exec(context.Background(), localTimeout, nil, append(r.hardening()[1:], "check-ignore", "-q", "--", r.RepoPath(probe))...)
	return err == nil
}
