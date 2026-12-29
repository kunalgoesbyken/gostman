package network

import (
	"log"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/kerberos"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/secretstore"
)

type Network struct {
	core  *core.Core
	vault *secretstore.Store
	coll  *collection.Collection

	mu         sync.Mutex
	global     engine.NetworkConfig
	failure    string
	layerKey   string
	layer      CollectionNetwork
	built      *engine.Network
	generation uint64
}

func New(app *core.Core, vault *secretstore.Store, coll *collection.Collection) *Network {
	return &Network{core: app, vault: vault, coll: coll}
}

func (n *Network) own() *engine.Network {
	n.mu.Lock()
	global := n.global
	n.mu.Unlock()
	built, err := engine.NewNetwork(global)
	if err != nil {
		return nil
	}
	return built
}

func (n *Network) UpdatePolicy() engine.Policy {
	return engine.Policy{Network: n.own()}
}

func (n *Network) Policy() engine.Policy {
	network, _ := n.current()
	trusted := n.coll.IsTrusted()
	return engine.Policy{Network: network, RevealSecrets: true, RecordBody: true, ProxyOverrides: trusted, ProxyWithheld: engine.ProxyWithheldUntrusted}
}

func (n *Network) SendPolicy() engine.Policy {
	policy := n.Policy()
	policy.ReadFile = n.coll.WorkspaceFiles()
	policy.OpenFile = n.coll.WorkspaceAttachments()
	trusted := n.coll.IsTrusted()
	policy.RawSockets = trusted
	policy.Kerberos = kerberosFor(trusted)
	if trusted {
		policy.AWSProfiles = awsSource(policy)
	}
	return policy
}

func kerberosFor(trusted bool) engine.KerberosProvider {
	if trusted {
		return kerberos.Open
	}
	return func(engine.KerberosSpec) (engine.KerberosSession, error) {
		return nil, engine.ErrKerberosUntrusted
	}
}

func (n *Network) savedConfig() (engine.NetworkConfig, error) {
	settings, err := appdata.ReadSettings()
	if err != nil {
		return engine.NetworkConfig{}, err
	}
	settings.Certificates = n.withPassphrases(passphraseScope, settings.Certificates)
	return globalConfig(settings)
}

func (n *Network) Load() {
	config, err := n.savedConfig()
	if err != nil {
		log.Printf("network settings were not applied: %v", err)
		n.reportFailure(err)
		return
	}
	n.useGlobal(config)
}
