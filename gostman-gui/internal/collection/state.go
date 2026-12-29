package collection

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"sync"

	"gostman-gui/internal/appdata"
)

const (
	workspaceStateFile = "workspaces.json"
	maxRecentFolders   = 8

	damagedStateNotice = "The list of workspace folders could not be read, so it was set aside as %s. Gostman started with an empty list, and trusted folders have to be trusted again."
)

type workspaceMemory struct {
	Trusted             bool                   `json:"trusted"`
	ActiveEnvironmentId string                 `json:"activeEnvironmentId"`
	Collapsed           []string               `json:"collapsed"`
	Tokens              map[string]oauthTokens `json:"tokens"`
	ProcessVariables    []string               `json:"processVariables,omitempty"`
	SecretScope         string                 `json:"secretScope,omitempty"`
}

type workspaceState struct {
	Current string                     `json:"current"`
	Recent  []string                   `json:"recent"`
	Pinned  []string                   `json:"pinned"`
	Names   map[string]string          `json:"names"`
	Folders map[string]workspaceMemory `json:"folders"`
}

var workspaceStateMutex sync.Mutex

func workspaceStatePath() string {
	return filepath.Join(appdata.Dir, workspaceStateFile)
}

func (m workspaceMemory) isCollapsed(folderId string) bool {
	for _, id := range m.Collapsed {
		if id == folderId {
			return true
		}
	}
	return false
}

func (m *workspaceMemory) keepCollapsed(folders []appdata.Folder) {
	m.Collapsed = []string{}
	for _, folder := range folders {
		if !folder.IsOpen {
			m.Collapsed = append(m.Collapsed, folder.Id)
		}
	}
}

func (s *workspaceState) memoryOf(path string) workspaceMemory {
	if s.Folders == nil {
		s.Folders = map[string]workspaceMemory{}
	}
	return s.Folders[path]
}

func (s *workspaceState) open(path string) {
	recent := []string{path}
	unpinned := 0
	if !s.isPinned(path) {
		unpinned = 1
	}
	for _, known := range s.Recent {
		if known == path {
			continue
		}
		if s.isPinned(known) {
			recent = append(recent, known)
			continue
		}
		if unpinned < maxRecentFolders {
			recent = append(recent, known)
			unpinned++
		}
	}
	s.Current, s.Recent = path, recent
}

func readWorkspaceStateFile() (workspaceState, error) {
	var state workspaceState
	content, err := os.ReadFile(workspaceStatePath())
	if errors.Is(err, fs.ErrNotExist) || (err == nil && len(content) == 0) {
		return state, nil
	}
	if err != nil {
		return state, fmt.Errorf("failed to read the list of folders: %w", err)
	}
	if err := json.Unmarshal(content, &state); err != nil {
		return setAsideState(err)
	}
	return state, nil
}

func setAsideState(damage error) (workspaceState, error) {
	aside, err := appdata.SetAside(workspaceStatePath())
	if err != nil {
		return workspaceState{}, fmt.Errorf("the list of folders is corrupted and could not be set aside (%s): %w", workspaceStatePath(), errors.Join(damage, err))
	}
	log.Printf("the list of folders is corrupted: %v", damage)
	appdata.Announce(fmt.Sprintf(damagedStateNotice, aside))
	return workspaceState{}, nil
}

func writeWorkspaceStateFile(state workspaceState) error {
	encoded, err := json.MarshalIndent(state, "", " ")
	if err != nil {
		return fmt.Errorf("failed to encode the list of folders: %w", err)
	}
	if err := appdata.ReplacePrivateFile(workspaceStatePath(), encoded); err != nil {
		return fmt.Errorf("failed to write the list of folders: %w", err)
	}
	return nil
}

func readWorkspaceState() (workspaceState, error) {
	workspaceStateMutex.Lock()
	defer workspaceStateMutex.Unlock()
	return readWorkspaceStateFile()
}

func recallWorkspace(path string) (workspaceMemory, error) {
	state, err := readWorkspaceState()
	return state.memoryOf(path), err
}

func mutateWorkspaceState(mutate func(state *workspaceState)) error {
	workspaceStateMutex.Lock()
	defer workspaceStateMutex.Unlock()
	state, err := readWorkspaceStateFile()
	if err != nil {
		return err
	}
	mutate(&state)
	return writeWorkspaceStateFile(state)
}

func clearWorkspaceState() error {
	workspaceStateMutex.Lock()
	defer workspaceStateMutex.Unlock()
	err := os.Remove(workspaceStatePath())
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	return err
}

func KnownFolder(path string) bool {
	state, err := readWorkspaceState()
	return err == nil && state.isKnown(path)
}

func Recent() ([]string, error) {
	state, err := readWorkspaceState()
	return state.Recent, err
}
