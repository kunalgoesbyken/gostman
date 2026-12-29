package network

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/secretstore"
)

const (
	passphraseScope = "network"
)

func passphraseKey(scope string, files appdata.CertificateFiles) string {
	return secretstore.Key(scope, strings.ToLower(strings.TrimSpace(files.Host)), files.CertFile)
}

func (n *Network) withPassphrases(scope string, certificates []appdata.CertificateFiles) []appdata.CertificateFiles {
	filled := make([]appdata.CertificateFiles, len(certificates))
	for i, files := range certificates {
		if files.Passphrase == "" && files.PassphraseSaved {
			files.Passphrase, files.PassphraseSaved = n.vault.Get(passphraseKey(scope, files))
		}
		filled[i] = files
	}
	return filled
}

func withoutPassphrases(certificates []appdata.CertificateFiles) []appdata.CertificateFiles {
	shown := make([]appdata.CertificateFiles, len(certificates))
	for i, files := range certificates {
		files.Passphrase = ""
		shown[i] = files
	}
	return shown
}

func (n *Network) keepPassphrases(settings appdata.Settings) (appdata.Settings, error) {
	kept := settings
	kept.Certificates = make([]appdata.CertificateFiles, len(settings.Certificates))
	wanted := map[string]bool{}
	for i, files := range settings.Certificates {
		key := passphraseKey(passphraseScope, files)
		if files.Passphrase != "" {
			if err := n.vault.Set(key, files.Passphrase); err != nil {
				return appdata.Settings{}, err
			}
			files.PassphraseSaved = true
		}
		if files.PassphraseSaved {
			wanted[key] = true
		}
		files.Passphrase = ""
		kept.Certificates[i] = files
	}
	return kept, n.vault.Reconcile(passphraseScope, wanted)
}

func collectionScope(root string) string {
	return secretstore.CollectionPassphrasePrefix + collection.ScopeOfFolder(root)
}

func (n *Network) collectionCertificates(root string, network workspace.Network) []appdata.CertificateFiles {
	certificates := make([]appdata.CertificateFiles, len(network.Certificates))
	for i, entry := range network.Certificates {
		certificates[i] = appdata.CertificateFiles{Host: entry.Host, CertFile: entry.Cert, KeyFile: entry.Key, PassphraseSaved: true}
	}
	return n.withPassphrases(collectionScope(root), certificates)
}
