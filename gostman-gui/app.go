package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mock"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/workspace"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const defaultEnvironmentName = "Default"

const maxPendingCancels = 256

type flight struct {
	cancel context.CancelFunc
}

type App struct {
	ctx        context.Context
	contextSet chan struct{}
	ready      chan struct{}

	inFlightMu     sync.Mutex
	inFlight       map[string]*flight
	pendingCancels []string

	links inbox[OpenLink]
	paths inbox[OpenPath]

	bodies  *bodyStore
	mockLog *engine.Batcher[mock.Entry]

	frameless bool

	savedWindow    windowState
	hasSavedWindow bool
	windowRestore  sync.Once

	unsaved atomic.Bool
}

func NewApp(frameless bool) *App {
	a := &App{
		contextSet: make(chan struct{}),
		ready:      make(chan struct{}),
		inFlight:   map[string]*flight{},
		frameless:  frameless,
		bodies:     newBodyStore(bodyTTL, bodyStoreLimit),
	}
	a.mockLog = engine.NewBatcher(a.emitMockBatch)
	return a
}

func (a *App) attach(ctx context.Context) {
	a.ctx = ctx
	close(a.contextSet)
}

func (a *App) context() context.Context {
	<-a.contextSet
	return a.ctx
}

func (a *App) startedContext() context.Context {
	select {
	case <-a.contextSet:
		return a.ctx
	default:
		return nil
	}
}

func (a *App) awaitReady() error {
	select {
	case <-a.ready:
		return nil
	default:
	}
	select {
	case <-a.ready:
		return nil
	case <-a.context().Done():
		return a.context().Err()
	}
}

func (a *App) current() (collectionStore, error) {
	if err := a.awaitReady(); err != nil {
		return nil, err
	}
	return storage.current(), nil
}

func (a *App) startup(ctx context.Context) {
	a.attach(ctx)
	if placesBeforeShow {
		a.restoreWindow()
	}
	a.restoreState()
	diskWatch.paused = func() bool { return wailsruntime.WindowIsMinimised(ctx) }
	diskWatch.reach = a.announceReachChange
	reuseQuestion = a.askToReuseSecrets
	moveQuestion = a.askIfMoved
	go diskWatch.watch(a.announceDiskChange)
	go a.restoreUpdate()
	a.receiveLaunchArguments()
}

func (a *App) restoreState() {
	defer close(a.ready)
	migrateSections()
	startBackups()
	go sweepForgottenSecrets()
	a.loadNetwork()
	restoreWorkspace()
}

type SavedData struct {
	Variables           string              `json:"variables,omitempty"`
	Environments        []Environment       `json:"environments"`
	ActiveEnvironmentId string              `json:"activeEnvironmentId"`
	Requests            []Request           `json:"requests"`
	Folders             []Folder            `json:"folders"`
	History             []HistoryEntry      `json:"history"`
	Cookies             []engine.CookieInfo `json:"cookies"`
	Settings            Settings            `json:"settings"`
	Restricted          bool                `json:"restricted,omitempty"`

	Globals                 []Environment      `json:"globals,omitempty"`
	ActiveGlobalId          string             `json:"activeGlobalId,omitempty"`
	CollectionVariables     string             `json:"collectionVariables,omitempty"`
	CollectionVariablesMeta string             `json:"collectionVariablesMeta,omitempty"`
	DotEnv                  map[string]string  `json:"dotEnv,omitempty"`
	CollectionSettings      workspace.Settings `json:"collectionSettings"`
	SharedOrder             bool               `json:"sharedOrder,omitempty"`
	Flows                   []workspace.Flow   `json:"flows,omitempty"`
	Specs                   []workspace.Spec   `json:"specs,omitempty"`

	SecretGaps map[string]map[string][]string `json:"secretGaps,omitempty"`
}

type Folder struct {
	workspace.Folder
	IsOpen bool `json:"isOpen"`
}

type (
	Request     = workspace.Request
	Environment = workspace.Environment
)

type HistoryEntry struct {
	Request
	StatusCode int           `json:"statusCode,omitempty"`
	NoResponse bool          `json:"noResponse,omitempty"`
	Calls      []HistoryCall `json:"calls,omitempty"`
	RequestID  string        `json:"requestId,omitempty"`
}

type HistoryCall struct {
	At         string            `json:"at"`
	StatusCode int               `json:"statusCode,omitempty"`
	NoResponse bool              `json:"noResponse,omitempty"`
	Reason     string            `json:"reason,omitempty"`
	DurationMs *int64            `json:"durationMs,omitempty"`
	Size       *int64            `json:"size,omitempty"`
	ResponseID string            `json:"responseId,omitempty"`
	Source     *responses.Source `json:"source,omitempty"`
	Host       string            `json:"host,omitempty"`
	Query      string            `json:"query,omitempty"`
}

var (
	appFolder    = responses.DataFolder()
	jsonfilePath = filepath.Join(appFolder, "gostman.json")
	dataMutex    sync.RWMutex
)

func writeData(data SavedData) error {
	encoded, err := json.Marshal(storedData{SavedData: data})
	if err != nil {
		return fmt.Errorf("failed to encode data: %w", err)
	}
	return writeDataFile(encoded)
}

func writeDataFile(encoded []byte) error {
	return writeAtomic(jsonfilePath, "data file", encoded, true)
}

func mutateData(mutate func(data *SavedData)) error {
	dataMutex.Lock()
	defer dataMutex.Unlock()

	stored, err := readStored()
	if err != nil {
		return err
	}
	mutate(&stored.SavedData)
	return writeStored(stored)
}

func withDefaultEnvironment(data SavedData) SavedData {
	if len(data.Environments) == 0 {
		variables := data.Variables
		if variables == "" {
			variables = "{}"
		}
		data.Environments = []Environment{{Id: uuid.NewString(), Name: defaultEnvironmentName, Variables: variables}}
	}
	if !hasEnvironment(data.Environments, data.ActiveEnvironmentId) {
		data.ActiveEnvironmentId = data.Environments[0].Id
	}
	data.Variables = ""
	return data
}

func hasEnvironment(environments []Environment, id string) bool {
	for _, environment := range environments {
		if environment.Id == id {
			return true
		}
	}
	return false
}

func readSavedData() (SavedData, error) {
	dataMutex.RLock()
	defer dataMutex.RUnlock()

	stored, err := readStored()
	if err != nil {
		return SavedData{}, err
	}
	data, err := storage.current().collection(stored.SavedData)
	if err != nil {
		return SavedData{}, err
	}
	data.History = loadSection[HistoryEntry](historySection, stored)
	data.Cookies = loadSection[engine.CookieInfo](cookiesSection, stored)
	return withDefaultEnvironment(data), nil
}

func (a *App) LoadData() (SavedData, error) {
	if err := a.awaitReady(); err != nil {
		return SavedData{}, err
	}
	data, err := readSavedData()
	if err != nil {
		return SavedData{}, err
	}
	if !data.Restricted {
		file := &vaultFile{}
		data.SecretGaps = map[string]map[string][]string{}
		data.Environments, data.SecretGaps[gapEnvironment] = vault.withSecrets(data.Environments, secretScope(), file)
		data.Globals, data.SecretGaps[gapGlobal] = vault.withSecrets(data.Globals, globalSecretScope, file)
		data.CollectionVariables, data.SecretGaps[gapCollection] = vault.withSharedSecrets(data.CollectionVariables, data.CollectionVariablesMeta, file)
		data.Folders, data.SecretGaps[gapFolder] = vault.withFolderSecrets(data.Folders, file)
	}
	if data.Requests == nil {
		data.Requests = []Request{}
	}
	if data.Folders == nil {
		data.Folders = []Folder{}
	}
	if data.History == nil {
		data.History = []HistoryEntry{}
	}
	if data.Cookies == nil {
		data.Cookies = []engine.CookieInfo{}
	}
	if data.Flows == nil {
		data.Flows = []workspace.Flow{}
	}
	if data.Specs == nil {
		data.Specs = []workspace.Spec{}
	}
	if data.Settings.Certificates == nil {
		data.Settings.Certificates = []CertificateFiles{}
	}
	return data, nil
}

func (a *App) SaveRequest(request Request) (Request, error) {
	saved, err := a.SaveRequests([]Request{request})
	if err != nil {
		return Request{}, err
	}
	return saved[0], nil
}

func (a *App) SaveRequests(requests []Request) ([]Request, error) {
	for i := range requests {
		if requests[i].Id == "" {
			requests[i].Id = uuid.NewString()
		}
	}
	store, err := a.current()
	if err != nil {
		return nil, err
	}
	return requests, store.saveRequests(requests)
}

func (a *App) DeleteRequests(ids []string) error {
	store, err := a.current()
	if err != nil {
		return err
	}
	return store.deleteRequests(ids)
}

func (a *App) SaveFolders(folders []Folder) error {
	store, err := a.current()
	if err != nil {
		return err
	}
	stripped, err := vault.withoutFolderSecrets(folders)
	if err != nil {
		return err
	}
	return store.saveFolders(stripped)
}

func (a *App) SaveFlows(flows []workspace.Flow) error {
	store, err := a.current()
	if err != nil {
		return err
	}
	return store.saveFlows(flows)
}

func (a *App) SaveSpecs(specs []workspace.Spec) ([]workspace.Spec, error) {
	store, err := a.current()
	if err != nil {
		return nil, err
	}
	return store.saveSpecs(specs)
}

func (a *App) ShareSiblingOrder() error {
	store, err := a.current()
	if err != nil {
		return err
	}
	return store.shareOrder()
}

func (a *App) SaveEnvironments(environments []Environment, activeId string) error {
	store, err := a.current()
	if err != nil {
		return err
	}
	stripped, err := vault.withoutSecrets(environments, secretScope())
	if err != nil {
		return err
	}
	return store.saveEnvironments(stripped, activeId)
}

func (a *App) ResetData() error {
	a.stopServers(a.context())
	captureJournal.Clear()
	if err := resetData(); err != nil {
		return err
	}
	a.loadNetwork()
	return nil
}

func resetData() error {
	dataMutex.Lock()
	defer dataMutex.Unlock()
	if err := forgetWorkspaces(); err != nil {
		return err
	}
	if err := forgetSecrets(); err != nil {
		return err
	}
	if err := forgetBackups(); err != nil {
		return err
	}
	damaged, _ := filepath.Glob(jsonfilePath + corruptSuffix + "-*")
	leftovers := append(append(sectionFiles(), damaged...), filepath.Join(appFolder, mockAppDataFile), filepath.Join(appFolder, captureAppDataFile), trashAppDataPath())
	if err := removeIfPresent(leftovers...); err != nil {
		return err
	}
	if err := os.RemoveAll(responses.ArchiveIn(appFolder)); err != nil {
		return err
	}
	return writeStored(storedData{})
}

func removeIfPresent(paths ...string) error {
	for _, path := range paths {
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
	}
	return nil
}

func (a *App) SendRequest(id string, request engine.Request) SentResponse {
	ctx, release := a.tracked(id, 0)
	defer release()

	return a.bodies.detach(engine.Send(ctx, request, a.sendPolicy()))
}

func (a *App) SendRequestLive(id string, request engine.Request) SentResponse {
	ctx, release := a.tracked(id, 0)
	defer release()

	return a.bodies.detach(engine.SendLive(ctx, request, a.sendPolicy(), func(messages []engine.StreamMessage) {
		wailsruntime.EventsEmit(a.context(), liveEventName, StreamBatch{StreamId: id, Messages: messages})
	}))
}

func (a *App) CancelRequest(id string) {
	a.inFlightMu.Lock()
	defer a.inFlightMu.Unlock()
	if current, ok := a.inFlight[id]; ok {
		current.cancel()
		return
	}
	if slices.Contains(a.pendingCancels, id) {
		return
	}
	if len(a.pendingCancels) == maxPendingCancels {
		a.pendingCancels = a.pendingCancels[1:]
	}
	a.pendingCancels = append(a.pendingCancels, id)
}

func (a *App) abort(id string) {
	a.inFlightMu.Lock()
	defer a.inFlightMu.Unlock()
	if current, ok := a.inFlight[id]; ok {
		current.cancel()
	}
}

func (a *App) tracked(id string, timeout time.Duration) (context.Context, func()) {
	_ = a.awaitReady()
	var ctx context.Context
	var cancel context.CancelFunc
	if timeout > 0 {
		ctx, cancel = context.WithTimeout(a.context(), timeout)
	} else {
		ctx, cancel = context.WithCancel(a.context())
	}
	own := a.track(id, cancel)
	return ctx, func() { a.release(id, own) }
}

func (a *App) track(id string, cancel context.CancelFunc) *flight {
	a.inFlightMu.Lock()
	defer a.inFlightMu.Unlock()
	own := &flight{cancel: cancel}
	a.inFlight[id] = own
	if index := slices.Index(a.pendingCancels, id); index >= 0 {
		a.pendingCancels = slices.Delete(a.pendingCancels, index, index+1)
		cancel()
	}
	return own
}

func (a *App) release(id string, own *flight) {
	a.inFlightMu.Lock()
	defer a.inFlightMu.Unlock()
	own.cancel()
	if a.inFlight[id] == own {
		delete(a.inFlight, id)
	}
}

func (a *App) PrepareRequest(request engine.Request) (engine.Prepared, error) {
	return engine.Prepare(request)
}

func (a *App) ExpandTexts(texts []string, variables string) ([]string, error) {
	return engine.ExpandTexts(texts, variables)
}

func (a *App) SaveFile(suggestedName, base64Data string) (bool, error) {
	content, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return false, fmt.Errorf("file content is not valid base64: %w", err)
	}
	path, err := wailsruntime.SaveFileDialog(a.context(), wailsruntime.SaveDialogOptions{DefaultFilename: safeFileName(suggestedName)})
	if err != nil || path == "" {
		return false, err
	}
	return true, os.WriteFile(path, content, 0644)
}

func (a *App) ParseCurl(command string) (engine.Request, error) {
	return engine.ParseCurl(command)
}

func safeFileName(name string) string {
	base := filepath.Base(filepath.FromSlash(strings.ReplaceAll(name, `\`, "/")))
	if strings.Trim(base, ". ") == "" || base == string(filepath.Separator) {
		return "download"
	}
	return base
}
