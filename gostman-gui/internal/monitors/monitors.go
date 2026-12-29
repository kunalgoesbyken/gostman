package monitors

import (
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/kunalgoesbyken/gostman/monitor"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/network"
	"gostman-gui/internal/secretstore"
)

const (
	monitorWebhookPrefix = "monitor-webhook:"
	runIDSeparators      = `/\:`
	unknownScope         = "%q is neither the app's data nor a folder in the list of workspaces"
	badRunID             = "the run id %q is not a plain name"
)

func monitorStore(scope string, keep int) (monitor.Store, error) {
	switch {
	case scope == "":
		scope = appdata.Dir
	case scope != appdata.Dir && !collection.KnownFolder(scope):
		return monitor.Store{}, fmt.Errorf(unknownScope, scope)
	}
	return monitor.Open(scope, keep)
}

func plainRunID(id string) bool {
	return id != "." && id != ".." && !strings.ContainsAny(id, runIDSeparators)
}

func ForgetRuns() error {
	store, err := monitorStore("", monitor.DefaultKeep)
	if err != nil {
		return err
	}
	return os.RemoveAll(store.Dir)
}

func (m *Monitors) MonitorRuns(scope string) ([]monitor.Record, error) {
	store, err := monitorStore(scope, monitor.DefaultKeep)
	if err != nil {
		return nil, err
	}
	return store.List(0)
}

func (m *Monitors) SaveMonitorRun(scope string, record monitor.Record, keep int) error {
	if record.ID == "" {
		return errors.New("the run has no id")
	}
	if !plainRunID(record.ID) {
		return fmt.Errorf(badRunID, record.ID)
	}
	store, err := monitorStore(scope, keep)
	if err != nil {
		return err
	}
	return store.Save(record)
}

func (m *Monitors) SaveMonitorWebhook(id, address string) error {
	if err := (monitor.Notifier{Address: address}).Validate(); err != nil {
		return err
	}
	return m.vault.Set(monitorWebhookPrefix+id, address)
}

func (m *Monitors) DeleteMonitorWebhook(id string) error {
	return m.vault.Remove(monitorWebhookPrefix + id)
}

func (m *Monitors) NotifyMonitor(id string, notice monitor.Notice) error {
	address, found := m.vault.Get(monitorWebhookPrefix + id)
	if !found {
		return errors.New("this monitor has no notification address")
	}
	return monitor.Notifier{Address: address, Transport: m.net.Policy().Transport(false)}.Post(m.core.Context(), notice)
}

type Monitors struct {
	core  *core.Core
	net   *network.Network
	vault *secretstore.Store
}

func New(app *core.Core, net *network.Network, vault *secretstore.Store) *Monitors {
	return &Monitors{core: app, net: net, vault: vault}
}
