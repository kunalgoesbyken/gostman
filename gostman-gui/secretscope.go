package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	sharedScopePrefix = "ws:"
	ownScopePrefix    = "own:"
	ownScopeBytes     = 16
	gapEnvironment    = "environment"
	gapGlobal         = "global"
	gapCollection     = "collection"
	gapFolder         = "folder"

	unknownSecretKind = "unknown kind of secret: %q"
	otherWorkspace    = "a workspace you used before"
	reuseTitle        = "Use saved secret values here?"
	reuseMessage      = "%s has the same workspace id or location as %s, which already has secret values saved on this computer. Use those values here?\n\nChoose Yes only if this folder is a moved or copied version of that workspace. Requests in this folder will be able to send the values."
	moveTitle         = "Is this the same workspace?"
	moveMessage       = "Is %q the workspace that was at %q?\n\nChoose Yes only if you moved or copied that workspace here. This folder then stays trusted, and its requests can send the secret values saved for that workspace."
)

var (
	reuseQuestion func(root string, others []string) bool
	moveQuestion  func(from, to string) bool
)

type SecretRef struct {
	Kind  string `json:"kind"`
	Owner string `json:"owner"`
	Name  string `json:"name"`
}

func scopeOfFolder(root string) string {
	state, err := readWorkspaceState()
	if err != nil {
		return root
	}
	if scope := state.memoryOf(root).SecretScope; scope != "" {
		return scope
	}
	return root
}

func ownScope(folder *workspace.Workspace) (string, error) {
	id, err := folder.ID()
	if err != nil || id == "" {
		return "", err
	}
	return sharedScopePrefix + id, nil
}

func isReplaced(remembered, scope string) bool {
	return strings.HasPrefix(remembered, sharedScopePrefix) && remembered != scope
}

func (s *workspaceState) sharingScope(scope, except string) []string {
	var paths []string
	for path, memory := range s.Folders {
		if memory.SecretScope == scope && path != except {
			paths = append(paths, path)
		}
	}
	return paths
}

func (a *App) askToReuseSecrets(root string, others []string) bool {
	state, err := readWorkspaceState()
	if err != nil {
		return false
	}
	names := make([]string, len(others))
	for i, path := range others {
		names[i] = fmt.Sprintf("%q (%s)", state.displayName(path), path)
	}
	known := otherWorkspace
	if len(names) > 0 {
		known = strings.Join(names, ", ")
	}
	isAgreed, err := a.agrees(reuseTitle, fmt.Sprintf(reuseMessage, fmt.Sprintf("%q", root), known))
	return err == nil && isAgreed
}

func (a *App) askIfMoved(from, to string) bool {
	isAgreed, err := a.agrees(moveTitle, fmt.Sprintf(moveMessage, to, from))
	return err == nil && isAgreed
}

func separateScope() (string, error) {
	random := make([]byte, ownScopeBytes)
	if _, err := rand.Read(random); err != nil {
		return "", err
	}
	return ownScopePrefix + hex.EncodeToString(random), nil
}

func chosenScope(folder *workspace.Workspace) (string, error) {
	root := folder.Root()
	state, err := readWorkspaceState()
	if err != nil {
		return "", err
	}
	scope, err := ownScope(folder)
	if err != nil {
		return "", err
	}
	memory, hasMemory := state.Folders[root]
	remembered := memory.SecretScope
	replaced := isReplaced(remembered, scope)
	if remembered != "" && !replaced {
		return remembered, nil
	}
	if scope == "" && (replaced || len(state.sharingScope(root, root)) > 0) {
		return separateScope()
	}
	if !replaced && (hasMemory || state.isKnown(root)) {
		return root, nil
	}
	if scope == "" {
		scope = root
	}
	others := state.sharingScope(scope, root)
	isTaken := len(others) > 0 || vault.holds(scope)
	if isTaken && (reuseQuestion == nil || !reuseQuestion(root, others)) {
		return separateScope()
	}
	return scope, nil
}

func bindSecretScope(folder *workspace.Workspace) error {
	root := folder.Root()
	scope, err := chosenScope(folder)
	if err != nil || scope == scopeOfFolder(root) {
		return err
	}
	return mutateWorkspaceState(func(state *workspaceState) {
		memory := state.memoryOf(root)
		if isReplaced(memory.SecretScope, scope) {
			memory = workspaceMemory{}
		}
		memory.SecretScope = scope
		state.Folders[root] = memory
	})
}

func secretScopeOfKind(kind string) (string, error) {
	switch kind {
	case gapEnvironment:
		return secretScope(), nil
	case gapGlobal:
		return globalSecretScope, nil
	case gapCollection:
		return secretScope() + sharedVariablesScope, nil
	case gapFolder:
		return secretScope() + folderVariablesScope, nil
	}
	return "", fmt.Errorf(unknownSecretKind, kind)
}

func (a *App) ForgetSecrets(refs []SecretRef) error {
	keys := make([]string, 0, len(refs))
	for _, ref := range refs {
		scope, err := secretScopeOfKind(ref.Kind)
		if err != nil {
			return err
		}
		keys = append(keys, secretKey(scope, ref.Owner, ref.Name))
	}
	return vault.forget(keys, time.Now())
}

func sweepForgottenSecrets() {
	if err := vault.sweep(time.Now()); err != nil {
		log.Printf("forgotten secrets were not removed: %v", err)
	}
}

var errNoOpenWorkspace = errors.New("no workspace folder is open")
