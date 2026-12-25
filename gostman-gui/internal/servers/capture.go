package servers

import (
	"fmt"
	"net/http"
	"path/filepath"
	"sync"

	"github.com/kunalgoesbyken/gostman/capture"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mock"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/network"
)

const (
	captureExchangeEventName = "capture:exchange"
	captureHeldEventName     = "capture:held"
	captureSettledEventName  = "capture:settled"
	captureAppDataFile       = "capture.yaml"
)

type CaptureState struct {
	Running  bool   `json:"running"`
	Address  string `json:"address"`
	Upstream string `json:"upstream"`
}

type networkTransport struct {
	net *network.Network
}

var (
	captureMutex   sync.Mutex
	captureServer  *capture.Server
	captureJournal capture.Journal
)

func (t networkTransport) RoundTrip(request *http.Request) (*http.Response, error) {
	return t.net.Policy().Transport(false).RoundTrip(request)
}

func (c *Capture) StartCapture(settings capture.Settings) (CaptureState, error) {
	captureMutex.Lock()
	defer captureMutex.Unlock()

	if captureServer != nil {
		return CaptureState{}, fmt.Errorf("the capture is already running at %s", captureServer.Address())
	}
	if settings.Port == 0 {
		settings.Port = capture.DefaultPort
	}
	config, err := capture.LoadConfig(c.captureConfigPath())
	if err != nil {
		return CaptureState{}, err
	}
	config = c.trustedCaptureConfig(config)
	settings.Rules, settings.BreakSeconds = config.Rules, config.BreakSeconds
	if folder := c.coll.OpenFolder(); folder != nil && !config.Restricted {
		settings.FilesRoot = folder.Root()
	}
	server, err := capture.Start(settings, networkTransport{c.net}, capture.Hooks{
		Exchange: c.keepExchange,
		Held:     func(held capture.Held) { wailsruntime.EventsEmit(c.core.Context(), captureHeldEventName, held) },
		Settled:  func(id int64) { wailsruntime.EventsEmit(c.core.Context(), captureSettledEventName, id) },
	})
	if err != nil {
		return CaptureState{}, err
	}
	captureServer = server
	return currentCaptureState(), nil
}

func (c *Capture) StopCapture() error {
	captureMutex.Lock()
	defer captureMutex.Unlock()

	if captureServer == nil {
		return nil
	}
	server := captureServer
	captureServer = nil
	return server.Stop()
}

func (c *Capture) CaptureStatus() CaptureState {
	captureMutex.Lock()
	defer captureMutex.Unlock()
	return currentCaptureState()
}

func (c *Capture) captureConfigPath() string {
	if folder := c.coll.OpenFolder(); folder != nil {
		return filepath.Join(folder.Root(), capture.ConfigFileName)
	}
	return captureAppDataPath()
}

func (c *Capture) trustedCaptureConfig(config capture.Config) capture.Config {
	if c.coll.IsTrusted() {
		return config
	}
	return config.Withheld()
}

func (c *Capture) CaptureConfig() (capture.Config, error) {
	config, err := capture.LoadConfig(c.captureConfigPath())
	return c.trustedCaptureConfig(config), err
}

func (c *Capture) SaveCaptureConfig(config capture.Config) error {
	captureMutex.Lock()
	defer captureMutex.Unlock()
	if !c.coll.IsTrusted() {
		return fmt.Errorf("trust this folder to change its capture rules")
	}
	files := c.coll.OpenFolder() != nil
	if err := capture.Validate(config.Rules, files); err != nil {
		return err
	}
	if err := c.coll.RequireReachableFolder(); err != nil {
		return err
	}
	if err := capture.SaveConfig(c.captureConfigPath(), config); err != nil {
		return err
	}
	if captureServer != nil {
		config = c.trustedCaptureConfig(config)
		return captureServer.UpdateRules(config.Rules, config.BreakSeconds)
	}
	return nil
}

func (c *Capture) ExportCaptureRules(rules []capture.Rule) (string, error) {
	data, err := capture.ExportRules(rules)
	return string(data), err
}

func (c *Capture) ImportCaptureRules(text string) ([]capture.Rule, error) {
	return capture.ImportRules([]byte(text), c.coll.OpenFolder() != nil && c.coll.IsTrusted())
}

func (c *Capture) CapturedHAR(ids []int64) (string, error) {
	exchanges := captureJournal.All()
	if len(ids) > 0 {
		exchanges = captureJournal.Find(ids)
	}
	data, err := capture.HAR(exchanges, engine.ProductVersion)
	return string(data), err
}

func (c *Capture) CapturedMockRule(id int64) (mock.Rule, error) {
	kept := captureJournal.Find([]int64{id})
	if len(kept) == 0 {
		return mock.Rule{}, fmt.Errorf("the exchange is no longer kept")
	}
	rule, ok := kept[0].MockRule()
	if !ok {
		return mock.Rule{}, fmt.Errorf("only a complete text response can become a mock rule")
	}
	return rule, nil
}

func (c *Capture) runningCapture() (*capture.Server, error) {
	captureMutex.Lock()
	defer captureMutex.Unlock()
	if captureServer == nil {
		return nil, fmt.Errorf("the capture is not running")
	}
	return captureServer, nil
}

func (c *Capture) HeldExchanges() []capture.Held {
	server, err := c.runningCapture()
	if err != nil {
		return []capture.Held{}
	}
	return server.Held()
}

func (c *Capture) ReleaseHeld(id int64, decision capture.Decision) error {
	server, err := c.runningCapture()
	if err != nil {
		return err
	}
	return server.Release(id, decision)
}

func (c *Capture) DropHeld(id int64) error {
	server, err := c.runningCapture()
	if err != nil {
		return err
	}
	return server.DropHeld(id)
}

func (c *Capture) CapturedExchanges() []capture.Exchange {
	return captureJournal.Summaries()
}

func (c *Capture) CapturedDetails(ids []int64) []capture.Exchange {
	return captureJournal.Find(ids)
}

func (c *Capture) ClearCaptured() {
	captureJournal.Clear()
}

func (c *Capture) keepExchange(exchange capture.Exchange) {
	stored := captureJournal.Add(exchange)
	wailsruntime.EventsEmit(c.core.Context(), captureExchangeEventName, stored.Summary())
}

func currentCaptureState() CaptureState {
	if captureServer == nil {
		return CaptureState{}
	}
	return CaptureState{Running: true, Address: captureServer.Address(), Upstream: captureServer.Upstream()}
}

func captureAppDataPath() string {
	return filepath.Join(appdata.Dir, captureAppDataFile)
}
