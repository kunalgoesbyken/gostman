package workspace

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"reflect"
	"sort"
	"strings"
	"sync"
	"syscall"

	"go.yaml.in/yaml/v3"
)

const (
	ManifestName          = "gostman.yaml"
	EnvironmentsDirectory = "environments"
	FolderFileName        = "folder.yaml"
	fileExtension         = ".yaml"
	shortFileExtension    = ".yml"
	hiddenPrefix          = "."
)

type State int

const (
	Missing State = iota
	Empty
	Existing
	Foreign
)

var (
	ErrNotEmpty = errors.New("the folder already contains files")

	ErrUnreachable = errors.New("the workspace folder cannot be reached")
)

type requestEntry struct {
	request Request
	path    string
	order   int64
	extras  requestExtras
	sent    *requestContent
}

func (e *requestEntry) seen() requestContent {
	if e.sent != nil {
		return *e.sent
	}
	return requestContent{request: e.request, order: e.order}
}

type folderEntry struct {
	folder Folder
	dir    string
	order  int64
	stored folderContent
	sent   *folderContent
	broken bool
	extras requestExtras
}

func (e *folderEntry) seen() folderContent {
	if e.sent != nil {
		return *e.sent
	}
	return e.stored
}

type environmentEntry struct {
	environment Environment
	path        string
	order       int64
	extras      []*yaml.Node
	sent        *Environment
}

func (e *environmentEntry) seen() Environment {
	if e.sent != nil {
		return *e.sent
	}
	return e.environment
}

type Workspace struct {
	mu           sync.Mutex
	disk         disk
	requests     map[string]*requestEntry
	folders      map[string]*folderEntry
	environments map[string]*environmentEntry
	flows        map[string]*flowEntry
	specs        map[string]Spec
	problems     []Problem
	notes        []Problem
	shown        shownSet
	listings     map[string]map[string]bool
	orders       map[string]int64
}

func isHidden(name string) bool {
	return strings.HasPrefix(name, hiddenPrefix)
}

func isYAMLFile(name string) bool {
	extension := strings.ToLower(path.Ext(name))
	return extension == fileExtension || extension == shortFileExtension
}

func isReservedName(directory, name string) bool {
	if strings.EqualFold(name, FolderFileName) {
		return true
	}
	return directory == "" && (strings.EqualFold(name, ManifestName) || strings.EqualFold(name, EnvironmentsDirectory))
}

func hasVisibleEntries(entries []fs.DirEntry) bool {
	for _, entry := range entries {
		if !isHidden(entry.Name()) {
			return true
		}
	}
	return false
}

func Inspect(root string) (State, error) {
	entries, err := os.ReadDir(root)
	if errors.Is(err, fs.ErrNotExist) {
		return Missing, nil
	}
	if err != nil {
		return Foreign, err
	}
	if hasManifest(root) {
		return Existing, nil
	}
	if hasVisibleEntries(entries) {
		return Foreign, nil
	}
	return Empty, nil
}

func IsWorkspace(path string) bool {
	state, err := Inspect(path)
	return err == nil && state == Existing
}

func NotWorkspace(root string) error {
	info, err := os.Stat(root)
	if errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("%s does not exist", root)
	}
	if err == nil && !info.IsDir() {
		return fmt.Errorf("%s is a file, not a Gostman workspace folder", root)
	}
	return fmt.Errorf("%s is not a Gostman workspace: it has no %s", root, ManifestName)
}

func hasManifest(directory string) bool {
	manifest, err := os.Lstat(filepath.Join(directory, ManifestName))
	return err == nil && manifest.Mode().IsRegular()
}

func FindRoot(from string) (string, bool) {
	directory, err := absoluteRoot(from)
	if err != nil {
		return "", false
	}
	for depth := 0; depth <= maxFolderDepth; depth++ {
		if hasManifest(directory) {
			return directory, true
		}
		parent := filepath.Dir(directory)
		if parent == directory {
			break
		}
		directory = parent
	}
	return "", false
}

func (w *Workspace) RequestIdAt(file string) (string, bool) {
	w.mu.Lock()
	defer w.mu.Unlock()
	relative, err := filepath.Rel(w.disk.root, file)
	if err != nil || !filepath.IsLocal(relative) {
		return "", false
	}
	wanted := filepath.ToSlash(relative)
	for id, entry := range w.requests {
		if entry.path == wanted {
			return id, true
		}
	}
	target, err := os.Stat(file)
	if err != nil {
		return "", false
	}
	for id, entry := range w.requests {
		if !strings.EqualFold(entry.path, wanted) {
			continue
		}
		if candidate, err := os.Stat(filepath.Join(w.disk.root, filepath.FromSlash(entry.path))); err == nil && os.SameFile(target, candidate) {
			return id, true
		}
	}
	return "", false
}

func absoluteRoot(root string) (string, error) {
	absolute, err := filepath.Abs(root)
	if err != nil {
		return "", fmt.Errorf("the folder path cannot be used: %w", err)
	}
	return absolute, nil
}

func Open(root string) (*Workspace, error) {
	absolute, err := absoluteRoot(root)
	if err != nil {
		return nil, err
	}
	workspace := &Workspace{disk: disk{root: absolute}}
	manifest, err := workspace.disk.read(ManifestName)
	if errors.Is(err, fs.ErrNotExist) || errors.Is(err, syscall.ENOTDIR) {
		return nil, NotWorkspace(root)
	}
	if err != nil {
		return nil, err
	}
	if err := checkManifest(manifest); err != nil {
		return nil, fmt.Errorf("%s: %w", ManifestName, err)
	}
	return workspace, workspace.Reload()
}

func Create(root string, collection Collection) (*Workspace, error) {
	absolute, err := absoluteRoot(root)
	if err != nil {
		return nil, err
	}
	state, err := Inspect(absolute)
	if err != nil {
		return nil, err
	}
	switch state {
	case Existing:
		return fillBlank(absolute, collection)
	case Foreign:
		return nil, ErrNotEmpty
	}
	if err := os.MkdirAll(absolute, dirPermissions); err != nil {
		return nil, err
	}
	manifest, err := encodeNewManifest()
	if err != nil {
		return nil, err
	}
	if err := (disk{root: absolute}).put(ManifestName, manifest); err != nil {
		return nil, err
	}
	if _, err := WriteGitignore(absolute); err != nil {
		return nil, err
	}
	if _, err := WriteGitattributes(absolute); err != nil {
		return nil, err
	}
	workspace, err := Open(absolute)
	if err != nil {
		return nil, err
	}
	return workspace, workspace.fill(collection)
}

func fillBlank(root string, collection Collection) (*Workspace, error) {
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil, err
	}
	for _, entry := range entries {
		if entry.Name() != ManifestName && !isHidden(entry.Name()) {
			return nil, ErrNotEmpty
		}
	}
	existing, err := Open(root)
	if err != nil {
		return nil, err
	}
	if !existing.isBlank() {
		return nil, ErrNotEmpty
	}
	return existing, existing.fill(collection)
}

func blankSettings() Settings {
	manifest, _ := encodeManifest()
	root, _ := parseDocument(manifest)
	settings, _ := readManifestSettings(root)
	return settings
}

func (w *Workspace) isBlank() bool {
	held := w.Collection()
	return len(held.Requests)+len(held.Folders)+len(held.Environments)+len(held.Flows)+len(held.Specs) == 0 &&
		held.Variables == emptyObject && held.VariablesMeta == emptyObject &&
		reflect.DeepEqual(held.Settings, blankSettings())
}

func (w *Workspace) fill(collection Collection) error {
	if err := w.SaveFolders(collection.Folders); err != nil {
		return err
	}
	if err := w.SaveRequests(collection.Requests); err != nil {
		return err
	}
	if err := w.SaveEnvironments(collection.Environments); err != nil {
		return err
	}
	if err := w.SaveMarkedVariables(collection.Variables, collection.VariablesMeta); err != nil {
		return err
	}
	if err := w.SaveSettings(collection.Settings); err != nil {
		return err
	}
	if err := w.SaveFlows(collection.Flows); err != nil {
		return err
	}
	if _, err := w.SaveSpecs(collection.Specs); err != nil {
		return err
	}
	if !collection.SharedOrder {
		return nil
	}
	return w.MarkSharedOrder()
}

func (w *Workspace) Root() string {
	return w.disk.root
}

func (w *Workspace) Observe(touched func(path string)) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.disk.touched = touched
}

func (w *Workspace) Problems() []Problem {
	w.mu.Lock()
	defer w.mu.Unlock()
	return append([]Problem{}, w.problems...)
}

func (w *Workspace) Notes() []Problem {
	w.mu.Lock()
	defer w.mu.Unlock()
	return append([]Problem{}, w.notes...)
}

func (w *Workspace) Reachable() bool {
	return hasManifest(w.disk.root)
}

func (w *Workspace) Reload() error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if err := w.disk.requireWorkspace(); err != nil {
		return err
	}
	scan := newScanner(w.disk)
	if err := scan.run(); err != nil {
		return err
	}
	w.requests, w.folders, w.environments, w.flows, w.specs, w.problems, w.notes = scan.requests, scan.folders, scan.environments, scan.flows, scan.specs, scan.problems, scan.notes
	return nil
}

func byOrderThenName(orderOf func(int) int64, nameOf func(int) string) func(int, int) bool {
	return func(first, second int) bool {
		if orderOf(first) != orderOf(second) {
			return orderOf(first) < orderOf(second)
		}
		return nameOf(first) < nameOf(second)
	}
}

func (w *Workspace) foldersIn(directory string) []*folderEntry {
	var children []*folderEntry
	for _, entry := range w.folders {
		if parentOf(entry.dir) == directory {
			children = append(children, entry)
		}
	}
	sort.Slice(children, byOrderThenName(
		func(i int) int64 { return children[i].order },
		func(i int) string { return children[i].dir },
	))
	return children
}

func sortedRequests(children []*requestEntry) []*requestEntry {
	sort.Slice(children, byOrderThenName(
		func(i int) int64 { return children[i].order },
		func(i int) string { return children[i].path },
	))
	return children
}

func (w *Workspace) orderedFolders() []*folderEntry {
	var ordered []*folderEntry
	var visit func(directory string)
	visit = func(directory string) {
		for _, entry := range w.foldersIn(directory) {
			ordered = append(ordered, entry)
			visit(entry.dir)
		}
	}
	visit("")
	return ordered
}

func (w *Workspace) orderedRequests() []*requestEntry {
	byDirectory := map[string][]*requestEntry{}
	for _, entry := range w.requests {
		directory := parentOf(entry.path)
		byDirectory[directory] = append(byDirectory[directory], entry)
	}
	ordered := sortedRequests(byDirectory[""])
	for _, folder := range w.orderedFolders() {
		ordered = append(ordered, sortedRequests(byDirectory[folder.dir])...)
	}
	return ordered
}

func (w *Workspace) orderedEnvironments() []*environmentEntry {
	ordered := make([]*environmentEntry, 0, len(w.environments))
	for _, entry := range w.environments {
		ordered = append(ordered, entry)
	}
	sort.Slice(ordered, byOrderThenName(
		func(i int) int64 { return ordered[i].order },
		func(i int) string { return ordered[i].path },
	))
	return ordered
}

func (w *Workspace) Collection() Collection {
	w.mu.Lock()
	defer w.mu.Unlock()
	collection := w.snapshot()
	w.rememberShown(collection)
	return collection
}

func (w *Workspace) EnvironmentCount() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	return len(w.environments)
}

func (w *Workspace) snapshot() Collection {
	collection := Collection{Requests: []Request{}, Folders: []Folder{}, Environments: []Environment{}, Variables: w.manifestObject(variablesKey), VariablesMeta: w.manifestObject(variablesMetaKey), Settings: w.manifestSettings(), SharedOrder: w.sharedOrder()}
	for _, entry := range w.orderedFolders() {
		folder := entry.folder
		folder.SortOrder = entry.order
		collection.Folders = append(collection.Folders, folder)
	}
	for _, entry := range w.orderedRequests() {
		request := entry.request
		request.SortOrder = entry.order
		collection.Requests = append(collection.Requests, request)
	}
	for _, entry := range w.orderedEnvironments() {
		collection.Environments = append(collection.Environments, entry.environment)
	}
	collection.Flows = w.orderedFlows()
	collection.Specs = w.orderedSpecs()
	return collection
}
