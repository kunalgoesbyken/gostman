package network

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"gostman-gui/internal/appdata"
)

type Settings struct {
	n *Network
}

func NewSettings(n *Network) *Settings {
	return &Settings{n: n}
}

func (b *Settings) SaveSettings(settings appdata.Settings) error {
	filled := settings
	filled.Certificates = b.n.withPassphrases(passphraseScope, settings.Certificates)
	config, err := globalConfig(filled)
	if err != nil {
		return err
	}
	kept, err := b.n.keepPassphrases(filled)
	if err != nil {
		return err
	}
	if err := appdata.Mutate(func(data *appdata.SavedData) { data.Settings = kept }); err != nil {
		return err
	}
	b.n.useGlobal(config)
	return nil
}

func (b *Settings) TestProxy(setting engine.Proxy, target, variables string) engine.ProxyProbe {
	return b.n.Policy().TestProxy(b.n.core.Context(), setting, target, variables)
}

func (b *Settings) CollectionNetwork() CollectionNetwork {
	_, status := b.n.current()
	return status
}

func (b *Settings) SaveCollectionPassphrase(host, certFile, passphrase string) error {
	folder := b.n.coll.OpenFolder()
	if folder == nil {
		return nil
	}
	scope := collectionScope(folder.Root())
	network, err := folder.Network()
	if err != nil {
		return err
	}
	wanted := map[string]bool{}
	for _, files := range b.n.collectionCertificates(folder.Root(), network) {
		if files.PassphraseSaved {
			wanted[passphraseKey(scope, files)] = true
		}
	}
	key := passphraseKey(scope, appdata.CertificateFiles{Host: host, CertFile: certFile})
	delete(wanted, key)
	if passphrase != "" {
		if err := b.n.vault.Set(key, passphrase); err != nil {
			return err
		}
		wanted[key] = true
	}
	defer b.n.forget()
	return b.n.vault.Reconcile(scope, wanted)
}
