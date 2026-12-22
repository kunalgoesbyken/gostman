package main

import (
	"context"
	"fmt"
	"path/filepath"
	"sync"

	"github.com/kunalgoesbyken/gostman/mock"
	"github.com/kunalgoesbyken/gostman/openapi"
)

const (
	mockRequestEventName = "mock:request"
	mockAppDataFile      = "mock.yaml"
)

type MockLogBatch struct {
	Entries []mock.Entry `json:"entries"`
}

type MockState struct {
	Running bool         `json:"running"`
	Address string       `json:"address"`
	Routes  []mock.Route `json:"routes"`
	Log     []mock.Entry `json:"log"`
}

var (
	mockMutex  sync.Mutex
	mockServer *mock.Server
)

func mockConfigPath() string {
	if folder := openFolder(); folder != nil {
		return filepath.Join(folder.Root(), mock.ConfigFileName)
	}
	return filepath.Join(appFolder, mockAppDataFile)
}

func (a *App) MockConfig() (mock.Config, error) {
	return mock.LoadConfig(mockConfigPath())
}

func (a *App) SaveMockConfig(config mock.Config) error {
	if err := requireReachableFolder(); err != nil {
		return err
	}
	return mock.SaveConfig(mockConfigPath(), config)
}

func (a *App) ExportMockRules(rules []mock.Rule) (string, error) {
	data, err := mock.ExportRules(rules)
	return string(data), err
}

func (a *App) ImportMockRules(text string) ([]mock.Rule, error) {
	return mock.ImportRules([]byte(text))
}

func (a *App) MockFromSpec(source openapi.Source) (mock.Spec, error) {
	return mock.FromSpec(a.context(), source, openapi.Options{Policy: a.policy(), AllowFiles: true})
}

func (a *App) MockRoutes(sources []mock.Source, variables string, config mock.Config) ([]mock.Route, error) {
	config.Files = workspaceFiles()
	return mock.Plan(sources, variables, config)
}

func (a *App) StartMock(sources []mock.Source, variables string, config mock.Config) (MockState, error) {
	mockMutex.Lock()
	defer mockMutex.Unlock()

	if mockServer != nil {
		return MockState{}, fmt.Errorf("the mock server is already running at %s", mockServer.Address())
	}
	if config.Settings.Port == 0 {
		config.Settings.Port = mock.DefaultPort
	}
	config.Files = workspaceFiles()
	server, err := mock.Start(sources, variables, config, a.mockLog.Add)
	if err != nil {
		return MockState{}, err
	}
	mockServer = server
	return currentMockState(), nil
}

func (a *App) UpdateMock(sources []mock.Source, variables string, config mock.Config) (MockState, error) {
	mockMutex.Lock()
	defer mockMutex.Unlock()

	if mockServer == nil {
		return MockState{}, fmt.Errorf("the mock server is not running")
	}
	config.Files = workspaceFiles()
	routes, err := mockServer.Update(sources, variables, config)
	if err != nil {
		return MockState{}, err
	}
	return MockState{Running: true, Address: mockServer.Address(), Routes: routes, Log: []mock.Entry{}}, nil
}

func (a *App) StopMock() error {
	mockMutex.Lock()
	defer mockMutex.Unlock()

	if mockServer == nil {
		return nil
	}
	server := mockServer
	mockServer = nil
	err := server.Stop()
	a.mockLog.Flush()
	return err
}

func (a *App) MockStatus() MockState {
	mockMutex.Lock()
	defer mockMutex.Unlock()
	return currentMockState()
}

func (a *App) ClearMockLog() {
	mockMutex.Lock()
	defer mockMutex.Unlock()
	if mockServer != nil {
		mockServer.ClearLog()
	}
}

func (a *App) stopMockOnQuit(context.Context) {
	a.StopMock()
}

func (a *App) emitMockBatch(entries []mock.Entry) {
	emitEvent(a.context(), mockRequestEventName, MockLogBatch{Entries: entries})
}

func currentMockState() MockState {
	if mockServer == nil {
		return MockState{Routes: []mock.Route{}, Log: []mock.Entry{}}
	}
	return MockState{Running: true, Address: mockServer.Address(), Routes: mockServer.Routes(), Log: mockServer.Log()}
}
