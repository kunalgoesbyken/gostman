package network

import "github.com/kunalgoesbyken/gostman/engine"

func (n *Network) refresh() {
	folder := n.coll.OpenFolder()
	key, status, network := describeCollection(folder)
	if n.built != nil && key == n.layerKey {
		return
	}
	config := n.global
	if folder != nil {
		certificates := n.collectionCertificates(folder.Root(), network)
		status.Certificates = withoutPassphrases(certificates)
		files := network.Files()
		files.Certificates = certificateFiles(certificates)
		if status.Error == "" && !status.Restricted && !files.IsEmpty() {
			config, status = n.withCollection(folder.Root(), files, status)
		}
	}
	built, err := engine.NewNetwork(config)
	if err != nil {
		status.Active, status.Error = false, err.Error()
		built, _ = engine.NewNetwork(n.global)
	}
	n.layerKey, n.layer, n.built = key, status, built
}

func (n *Network) withCollection(root string, files engine.NetworkFiles, status CollectionNetwork) (engine.NetworkConfig, CollectionNetwork) {
	layer, err := files.Read(engine.FolderFiles(root))
	if err != nil {
		status.Error = err.Error()
		return n.global, status
	}
	status.Active = true
	return n.global.With(layer), status
}

func (n *Network) current() (*engine.Network, CollectionNetwork) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.refresh()
	status := n.layer
	status.GlobalError = n.failure
	return n.built, status
}

func (n *Network) useGlobal(config engine.NetworkConfig) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.global, n.built, n.failure = config, nil, ""
}

func (n *Network) reportFailure(err error) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.failure = err.Error()
}

func (n *Network) forget() {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.built = nil
}
