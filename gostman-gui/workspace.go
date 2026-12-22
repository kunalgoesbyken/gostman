package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	pickFolderTitle = "Choose a folder for the collection"
	emptyVariables  = "{}"
	nestedWorkspace = "gostman"
	foreignFolder   = "this folder and its gostman folder already have files that are not a Gostman workspace; choose an empty folder or one that holds a workspace"
	occupiedFolder  = "this folder and its gostman folder already have files; choose an empty folder to save the collection to"
	nestedNotice    = "%s already holds other files, so the collection is kept in its %s folder."
	missingFolder   = "this folder no longer exists"
	notWorkspace    = "that folder is not a Gostman workspace"
	differentFolder = "that folder is a different workspace: its id does not match the one that was open"
	listedFolder    = "that folder is already in your workspace list; open it from there"
	folderIsBack    = "the folder is back at its old place, so nothing was changed"
	notConfirmed    = "nothing was changed"
	noFolderChosen  = "choose a folder first"
	fallbackNotice  = "The folder %s could not be opened: %v. The collection saved on this computer is shown instead."
	untrustedFiles  = "this folder is not trusted yet, so its requests cannot read files; trust the folder first"
	trustDeclined   = "trust was not granted"
	trustTitle      = "Trust this folder?"
	trustMessage    = "Trusting %s lets its requests and scripts read files on this computer, start programs and open raw network connections. Only trust a folder from a source you know."
	answerYes       = "Yes"
	answerNo        = "No"

	renamedEnvironment = "The environment %q of %q is saved as %q, because a folder workspace keeps one list of environments and another one has the same name."
)

type WorkspaceStatus struct {
	Path       string              `json:"path"`
	Name       string              `json:"name"`
	Workspaces []WorkspaceEntry    `json:"workspaces"`
	Problems   []workspace.Problem `json:"problems"`
	Notice     string              `json:"notice"`

	Unreachable bool `json:"unreachable"`
}

func trust(memory *workspaceMemory) {
	memory.Trusted = true
}

type folderStore struct {
	folder *workspace.Workspace
}

func toFileFolders(folders []Folder) []workspace.Folder {
	converted := make([]workspace.Folder, len(folders))
	for i, folder := range folders {
		converted[i] = folder.Folder
	}
	return converted
}

func toFileCollection(data SavedData) workspace.Collection {
	return workspace.Collection{
		Requests:      data.Requests,
		Folders:       toFileFolders(data.Folders),
		Environments:  data.Environments,
		Variables:     data.CollectionVariables,
		VariablesMeta: data.CollectionVariablesMeta,
		Settings:      data.CollectionSettings,
		SharedOrder:   data.SharedOrder,
		Flows:         data.Flows,
		Specs:         data.Specs,
	}
}

func withoutBlankAuth(request Request) Request {
	if workspace.IsBlankAuth(request.Auth) {
		request.Auth = engine.Auth{}
	}
	return request
}

func fromFileRequests(loaded []workspace.Request, memory workspaceMemory) []Request {
	requests := make([]Request, len(loaded))
	for i, request := range loaded {
		requests[i] = withoutBlankAuth(memory.withTokens(request))
	}
	return requests
}

func fromFileFolders(loaded []workspace.Folder, memory workspaceMemory) []Folder {
	folders := make([]Folder, len(loaded))
	for i, folder := range loaded {
		folders[i] = Folder{Folder: folder, IsOpen: !memory.isCollapsed(folder.Id)}
	}
	return folders
}

func (s folderStore) collection(data SavedData) (SavedData, error) {
	memory, err := recallWorkspace(s.folder.Root())
	if err != nil {
		return data, err
	}
	loaded := s.folder.Collection()
	data.Variables = ""
	data.Requests = fromFileRequests(loaded.Requests, memory)
	data.Folders = fromFileFolders(loaded.Folders, memory)
	data.Environments = loaded.Environments
	data.ActiveEnvironmentId = memory.ActiveEnvironmentId
	data.CollectionVariables = loaded.Variables
	data.CollectionVariablesMeta = loaded.VariablesMeta
	data.CollectionSettings = loaded.Settings
	data.SharedOrder = loaded.SharedOrder
	data.Flows = loaded.Flows
	data.Specs = loaded.Specs
	data.DotEnv = s.folder.DotEnv()
	data.Restricted = !memory.Trusted
	return data, nil
}

func (s folderStore) remember(update func(memory *workspaceMemory)) error {
	return mutateWorkspaceState(func(state *workspaceState) {
		memory := state.memoryOf(s.folder.Root())
		update(&memory)
		state.Folders[s.folder.Root()] = memory
	})
}

func (s folderStore) saveRequests(requests []Request) error {
	if err := s.remember(func(memory *workspaceMemory) { memory.keepTokens(requests) }); err != nil {
		return err
	}
	return s.folder.SaveRequests(requests)
}

func (s folderStore) deleteRequests(ids []string) error {
	forget := func(memory *workspaceMemory) {
		for _, id := range ids {
			delete(memory.Tokens, id)
		}
	}
	if err := s.remember(forget); err != nil {
		return err
	}
	return s.folder.DeleteRequests(ids)
}

func (s folderStore) saveFolders(folders []Folder) error {
	if err := s.remember(func(memory *workspaceMemory) { memory.keepCollapsed(folders) }); err != nil {
		return err
	}
	return s.folder.SaveFolders(toFileFolders(folders))
}

func isUntouchedDefault(environments []Environment) bool {
	return len(environments) == 1 && environments[0].Name == defaultEnvironmentName && environments[0].Variables == emptyVariables
}

func (s folderStore) saveEnvironments(environments []Environment, activeId string) error {
	if err := s.remember(func(memory *workspaceMemory) { memory.ActiveEnvironmentId = activeId }); err != nil {
		return err
	}
	if isUntouchedDefault(environments) && len(s.folder.Collection().Environments) == 0 {
		return nil
	}
	return s.folder.SaveEnvironments(environments)
}

func (s folderStore) saveVariables(text, meta string) error {
	return s.folder.SaveMarkedVariables(text, meta)
}

func (s folderStore) saveSettings(settings workspace.Settings) error {
	return s.folder.SaveSettings(settings)
}

func (s folderStore) saveFlows(flows []workspace.Flow) error {
	return s.folder.SaveFlows(flows)
}

func (s folderStore) saveSpecs(specs []workspace.Spec) ([]workspace.Spec, error) {
	return s.folder.SaveSpecs(specs)
}

func (s folderStore) shareOrder() error {
	return s.folder.MarkSharedOrder()
}

func requireReachableFolder() error {
	if folder := openFolder(); folder != nil && !folder.Reachable() {
		return fmt.Errorf("%w: %s", workspace.ErrUnreachable, folder.Root())
	}
	return nil
}

func openFolder() *workspace.Workspace {
	if store, isFolder := storage.current().(folderStore); isFolder {
		return store.folder
	}
	return nil
}

func currentStatus() (WorkspaceStatus, error) {
	state, err := readWorkspaceState()
	if err != nil {
		return WorkspaceStatus{}, err
	}
	status := WorkspaceStatus{Workspaces: workspaceEntries(state), Problems: []workspace.Problem{}, Notice: storage.takeNotice()}
	if folder := openFolder(); folder != nil {
		status.Path, status.Name, status.Problems = folder.Root(), state.displayName(folder.Root()), folder.Problems()
		status.Unreachable = !folder.Reachable()
	}
	return status, nil
}

func activate(folder *workspace.Workspace) (WorkspaceStatus, error) {
	if err := bindSecretScope(folder); err != nil {
		return WorkspaceStatus{}, err
	}
	if err := mutateWorkspaceState(func(state *workspaceState) { state.open(folder.Root()) }); err != nil {
		return WorkspaceStatus{}, err
	}
	storage.use(folderStore{folder: folder})
	return currentStatus()
}

func chosenFolder(path string) (string, error) {
	if strings.TrimSpace(path) == "" {
		return "", errors.New(noFolderChosen)
	}
	return filepath.Abs(path)
}

func createTrusted(path string) (*workspace.Workspace, error) {
	folder, err := workspace.Create(path, workspace.Collection{SharedOrder: true})
	if err != nil {
		return nil, err
	}
	scope, err := ownScope(folder)
	if err != nil {
		return nil, err
	}
	return folder, folderStore{folder: folder}.remember(func(memory *workspaceMemory) {
		trust(memory)
		memory.SecretScope = scope
	})
}

func placement(path string) (string, workspace.State, error) {
	state, err := workspace.Inspect(path)
	if err != nil || state != workspace.Foreign {
		return path, state, err
	}
	nested := filepath.Join(path, nestedWorkspace)
	state, err = workspace.Inspect(nested)
	return nested, state, err
}

func announcePlacement(path, target string) {
	if target != path {
		storage.announce(fmt.Sprintf(nestedNotice, filepath.Base(path), nestedWorkspace))
	}
}

func openOrCreateAt(path, target string, state workspace.State) (*workspace.Workspace, error) {
	switch {
	case state == workspace.Existing:
		return workspace.Open(target)
	case state == workspace.Empty, state == workspace.Missing && target != path:
		return createTrusted(target)
	case state == workspace.Missing:
		return nil, errors.New(missingFolder)
	}
	return nil, errors.New(foreignFolder)
}

func openOrCreate(path string) (*workspace.Workspace, error) {
	target, state, err := placement(path)
	if err != nil {
		return nil, err
	}
	folder, err := openOrCreateAt(path, target, state)
	if err == nil {
		announcePlacement(path, target)
	}
	return folder, err
}

func reopen(path string) (*workspace.Workspace, error) {
	state, err := workspace.Inspect(path)
	if err == nil && state == workspace.Missing {
		return nil, errors.New(missingFolder)
	}
	return workspace.Open(path)
}

func restoreWorkspace() {
	state, err := readWorkspaceState()
	if err != nil || state.Current == "" {
		return
	}
	folder, err := reopen(state.Current)
	if err == nil {
		err = bindSecretScope(folder)
	}
	if err == nil {
		storage.use(folderStore{folder: folder})
		return
	}
	storage.announce(fmt.Sprintf(fallbackNotice, state.Current, err))
	mutateWorkspaceState(func(state *workspaceState) { state.Current = "" })
}

func forgetWorkspaces() error {
	storage.use(appDataStore{})
	return clearWorkspaceState()
}

func (a *App) WorkspaceStatus() (WorkspaceStatus, error) {
	if err := a.awaitReady(); err != nil {
		return WorkspaceStatus{}, err
	}
	return currentStatus()
}

func (a *App) PickWorkspaceFolder(title string) (string, error) {
	if strings.TrimSpace(title) == "" {
		title = pickFolderTitle
	}
	return wailsruntime.OpenDirectoryDialog(a.context(), wailsruntime.OpenDialogOptions{Title: title, CanCreateDirectories: true})
}

func (a *App) OpenWorkspace(path string) (WorkspaceStatus, error) {
	chosen, err := chosenFolder(path)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	folder, err := openOrCreate(chosen)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	return activate(folder)
}

func (a *App) SaveCollectionToFolder(path string) (WorkspaceStatus, error) {
	chosen, err := chosenFolder(path)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	data, err := a.LoadData()
	if err != nil {
		return WorkspaceStatus{}, err
	}
	target, _, err := placement(chosen)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	shared, renamed := sharedEnvironments(data.Environments, data.Folders)
	stripped, secrets := splitSecrets(shared)
	data.Environments = stripped
	_, sharedSecrets := splitSecrets(sharedVariablesList(data.CollectionVariables, data.CollectionVariablesMeta))
	_, folderSecrets := splitSecrets(folderVariableLists(data.Folders))
	folder, err := workspace.Create(target, toFileCollection(data))
	if errors.Is(err, workspace.ErrNotEmpty) {
		return WorkspaceStatus{}, errors.New(occupiedFolder)
	}
	if err != nil {
		return WorkspaceStatus{}, err
	}
	if err := bindSecretScope(folder); err != nil {
		return WorkspaceStatus{}, err
	}
	scope := scopeOfFolder(folder.Root())
	if err := vault.keep(scope, secrets); err != nil {
		return WorkspaceStatus{}, err
	}
	if err := vault.keep(scope+sharedVariablesScope, sharedSecrets); err != nil {
		return WorkspaceStatus{}, err
	}
	if err := vault.keep(scope+folderVariablesScope, folderSecrets); err != nil {
		return WorkspaceStatus{}, err
	}
	store := folderStore{folder: folder}
	err = store.remember(func(memory *workspaceMemory) {
		trust(memory)
		memory.ActiveEnvironmentId = data.ActiveEnvironmentId
		memory.keepTokens(data.Requests)
		memory.keepCollapsed(data.Folders)
	})
	if err != nil {
		return WorkspaceStatus{}, err
	}
	announcePlacement(chosen, target)
	for _, notice := range renamed {
		storage.announce(notice)
	}
	return activate(folder)
}

func sharedEnvironments(environments []Environment, folders []Folder) ([]Environment, []string) {
	names := map[string]string{}
	for _, folder := range folders {
		names[folder.Id] = folder.Name
	}
	scopeOf := func(environment Environment) string {
		if _, known := names[environment.FolderId]; known {
			return environment.FolderId
		}
		return ""
	}
	scopes := map[string]map[string]bool{}
	taken := map[string]bool{}
	for _, environment := range environments {
		if scopes[environment.Name] == nil {
			scopes[environment.Name] = map[string]bool{}
		}
		scopes[environment.Name][scopeOf(environment)] = true
		taken[environment.Name] = true
	}
	var notices []string
	shared := slices.Clone(environments)
	for i, environment := range shared {
		scope := scopeOf(environment)
		if scope == "" || len(scopes[environment.Name]) < 2 {
			continue
		}
		renamed := unusedName(fmt.Sprintf("%s (%s)", environment.Name, names[scope]), taken)
		notices = append(notices, fmt.Sprintf(renamedEnvironment, environment.Name, names[scope], renamed))
		shared[i].Name = renamed
	}
	return shared, notices
}

func unusedName(wanted string, taken map[string]bool) string {
	name := wanted
	for count := 2; taken[name]; count++ {
		name = fmt.Sprintf("%s %d", wanted, count)
	}
	taken[name] = true
	return name
}

func workspaceFiles() engine.FileReader {
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return engine.LocalFiles()
	}
	root := store.folder.Root()
	read := engine.FolderFiles(root)
	return func(path string) ([]byte, error) {
		if err := requireTrust(root, untrustedFiles); err != nil {
			return nil, err
		}
		return read(path)
	}
}

func workspaceAttachments() engine.FileOpener {
	open := engine.LocalOpener()
	store, isFolder := storage.current().(folderStore)
	if !isFolder {
		return open
	}
	root := store.folder.Root()
	return func(path string) (*os.File, error) {
		if err := requireTrust(root, untrustedFiles); err != nil {
			return nil, err
		}
		return open(path)
	}
}

func (a *App) AttachmentSize(path string) (int64, error) {
	file, err := workspaceAttachments()(path)
	if err != nil {
		return 0, err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return 0, err
	}
	if !info.Mode().IsRegular() {
		return 0, fmt.Errorf("%q is not a regular file", path)
	}
	return info.Size(), nil
}

func (a *App) agrees(title, message string) (bool, error) {
	answer, err := wailsruntime.MessageDialog(a.context(), wailsruntime.MessageDialogOptions{
		Type:          wailsruntime.QuestionDialog,
		Title:         title,
		Message:       message,
		Buttons:       []string{answerYes, answerNo},
		DefaultButton: answerNo,
		CancelButton:  answerNo,
	})
	return answer == answerYes, err
}

func (a *App) confirmTrust(root string) (bool, error) {
	return a.agrees(trustTitle, fmt.Sprintf(trustMessage, root))
}

func (a *App) TrustWorkspace() error {
	store, isFolder := storage.current().(folderStore)
	if !isFolder || trustedFolder(store.folder.Root()) {
		return nil
	}
	confirmed, err := a.confirmTrust(store.folder.Root())
	if err != nil {
		return err
	}
	if !confirmed {
		return errors.New(trustDeclined)
	}
	return store.remember(trust)
}

func (a *App) CloseWorkspace() (WorkspaceStatus, error) {
	if err := mutateWorkspaceState(func(state *workspaceState) { state.Current = "" }); err != nil {
		return WorkspaceStatus{}, err
	}
	storage.use(appDataStore{})
	return currentStatus()
}

func isSameFolder(a, b string) bool {
	if a == b {
		return true
	}
	first, err := os.Stat(a)
	if err != nil {
		return false
	}
	second, err := os.Stat(b)
	return err == nil && os.SameFile(first, second)
}

func checkMove(from string, folder *workspace.Workspace) error {
	state, err := readWorkspaceState()
	if err != nil {
		return err
	}
	to := folder.Root()
	if _, remembered := state.Folders[to]; remembered || state.isKnown(to) || state.isPinned(to) {
		return errors.New(listedFolder)
	}
	id, isShared := strings.CutPrefix(scopeOfFolder(from), sharedScopePrefix)
	current, err := folder.ID()
	if err != nil {
		return err
	}
	if isShared && current != id {
		return errors.New(differentFolder)
	}
	if moveQuestion == nil || !moveQuestion(from, to) {
		return errors.New(notConfirmed)
	}
	return nil
}

func (a *App) RelocateWorkspace(path string) (WorkspaceStatus, error) {
	old := openFolder()
	if old == nil {
		return WorkspaceStatus{}, errNoOpenWorkspace
	}
	chosen, err := chosenFolder(path)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	target, state, err := placement(chosen)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	if state != workspace.Existing {
		return WorkspaceStatus{}, errors.New(notWorkspace)
	}
	folder, err := workspace.Open(target)
	if err != nil {
		return WorkspaceStatus{}, err
	}
	from := old.Root()
	if isSameFolder(from, folder.Root()) {
		folder = old
		if err := old.Reload(); err != nil {
			return WorkspaceStatus{}, err
		}
	} else {
		if old.Reachable() {
			return WorkspaceStatus{}, errors.New(folderIsBack)
		}
		if err := checkMove(from, folder); err != nil {
			return WorkspaceStatus{}, err
		}
		if err := mutateWorkspaceState(func(state *workspaceState) { state.relocate(from, folder.Root()) }); err != nil {
			return WorkspaceStatus{}, err
		}
		storage.use(folderStore{folder: folder})
	}
	diskWatch.compareAway(folder.Root())
	diskWatch.forget()
	return currentStatus()
}

func (a *App) ReloadWorkspace() (WorkspaceStatus, error) {
	if folder := openFolder(); folder != nil {
		if err := folder.Reload(); err != nil {
			return WorkspaceStatus{}, err
		}
	}
	return currentStatus()
}
