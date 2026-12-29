package erase

import (
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/monitors"
	"gostman-gui/internal/network"
	"gostman-gui/internal/secretconn"
	"gostman-gui/internal/secretstore"
	"gostman-gui/internal/servers"
)

type Erase struct {
	servers *servers.Servers
	coll    *collection.Collection
	vault   *secretstore.Store
	net     *network.Network
}

func New(running *servers.Servers, coll *collection.Collection, vault *secretstore.Store, net *network.Network) *Erase {
	return &Erase{servers: running, coll: coll, vault: vault, net: net}
}

func (e *Erase) ResetData() error {
	e.servers.StopAll()
	e.servers.ClearJournal()
	if err := e.reset(); err != nil {
		return err
	}
	e.net.Load()
	return nil
}

func (e *Erase) reset() error {
	return appdata.Exclusive(func() error {
		if err := e.coll.Forget(); err != nil {
			return err
		}
		if err := secretconn.Forget(e.vault); err != nil {
			return err
		}
		if err := monitors.ForgetRuns(); err != nil {
			return err
		}
		if err := appdata.Clear(appdata.PreferenceFiles()...); err != nil {
			return err
		}
		return appdata.WriteEmpty()
	})
}
