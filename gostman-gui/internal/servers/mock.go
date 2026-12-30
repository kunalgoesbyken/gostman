package servers

import (
	"fmt"
	"path/filepath"
	"sync"

	"github.com/kunalgoesbyken/gostman/mock"
	"github.com/kunalgoesbyken/gostman/openapi"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/appdata"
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

func (m *Mock) mockConfigPath() string {
	if folder := m.coll.OpenFolder(); folder != nil {
		return filepath.Join(folder.Root(), mock.ConfigFileName)
	}
	return mockAppDataPath()
}

func (m *Mock) MockConfig() (mock.Config, error) {
	return mock.LoadConfig(m.mockConfigPath())
}

func (m *Mock) SaveMockConfig(config mock.Config) error {
	if err := m.coll.RequireReachableFolder(); err != nil {
		return err
	}
	return mock.SaveConfig(m.mockConfigPath(), config)
}

func (m *Mock) ExportMockRules(rules []mock.Rule) (string, error) {
	data, err := mock.ExportRules(rules)
	return string(data), err
}

func (m *Mock) ImportMockRules(text string) ([]mock.Rule, error) {
	return mock.ImportRules([]byte(text))
}

func (m *Mock) MockFromSpec(source openapi.Source) (mock.Spec, error) {
	return mock.FromSpec(m.core.Context(), source, openapi.Options{Policy: m.net.Policy(), AllowFiles: m.coll.IsTrusted()})
}

func (m *Mock) MockRoutes(sources []mock.Source, variables string, config mock.Config) ([]mock.Route, error) {
	config.Files = m.coll.WorkspaceFiles()
	return mock.Plan(sources, variables, config)
}

func (m *Mock) StartMock(sources []mock.Source, variables string, config mock.Config) (MockState, error) {
	mockMutex.Lock()
	defer mockMutex.Unlock()

	if mockServer != nil {
		return MockState{}, fmt.Errorf("the mock server is already running at %s", mockServer.Address())
	}
	if config.Settings.Port == 0 {
		config.Settings.Port = mock.DefaultPort
	}
	config.Files = m.coll.WorkspaceFiles()
	server, err := mock.Start(sources, variables, config, m.log.Add)
	if err != nil {
		return MockState{}, err
	}
	mockServer = server
	return currentMockState(), nil
}

func (m *Mock) UpdateMock(sources []mock.Source, variables string, config mock.Config) (MockState, error) {
	mockMutex.Lock()
	defer mockMutex.Unlock()

	if mockServer == nil {
		return MockState{}, fmt.Errorf("the mock server is not running")
	}
	config.Files = m.coll.WorkspaceFiles()
	routes, err := mockServer.Update(sources, variables, config)
	if err != nil {
		return MockState{}, err
	}
	return MockState{Running: true, Address: mockServer.Address(), Routes: routes, Log: []mock.Entry{}}, nil
}

func (m *Mock) StopMock() error {
	mockMutex.Lock()
	defer mockMutex.Unlock()

	if mockServer == nil {
		return nil
	}
	server := mockServer
	mockServer = nil
	err := server.Stop()
	m.log.Flush()
	return err
}

func (m *Mock) MockStatus() MockState {
	mockMutex.Lock()
	defer mockMutex.Unlock()
	return currentMockState()
}

func (m *Mock) ClearMockLog() {
	mockMutex.Lock()
	defer mockMutex.Unlock()
	if mockServer != nil {
		mockServer.ClearLog()
	}
}

func (m *Mock) emitBatch(entries []mock.Entry) {
	wailsruntime.EventsEmit(m.core.Context(), mockRequestEventName, MockLogBatch{Entries: entries})
}

func currentMockState() MockState {
	if mockServer == nil {
		return MockState{Routes: []mock.Route{}, Log: []mock.Entry{}}
	}
	return MockState{Running: true, Address: mockServer.Address(), Routes: mockServer.Routes(), Log: mockServer.Log()}
}

func mockAppDataPath() string {
	return filepath.Join(appdata.Dir, mockAppDataFile)
}
