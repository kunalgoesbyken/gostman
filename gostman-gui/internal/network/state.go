package network

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

func (n *Network) build(folder *workspace.Workspace, status CollectionNetwork, network workspace.Network, global engine.NetworkConfig) (*engine.Network, CollectionNetwork) {
	config := global
	if folder != nil {
		certificates := n.collectionCertificates(folder.Root(), network)
		status.Certificates = withoutPassphrases(certificates)
		files := network.Files()
		files.Certificates = certificateFiles(certificates)
		if status.Error == "" && !status.Restricted && !files.IsEmpty() {
			config, status = withCollection(global, folder.Root(), files, status)
		}
	}
	built, err := engine.NewNetwork(config)
	if err != nil {
		status.Active, status.Error = false, err.Error()
		built, _ = engine.NewNetwork(global)
	}
	return built, status
}

func withCollection(global engine.NetworkConfig, root string, files engine.NetworkFiles, status CollectionNetwork) (engine.NetworkConfig, CollectionNetwork) {
	layer, err := files.Read(engine.FolderFiles(root))
	if err != nil {
		status.Error = err.Error()
		return global, status
	}
	status.Active = true
	return global.With(layer), status
}

func (n *Network) current() (*engine.Network, CollectionNetwork) {
	folder := n.coll.OpenFolder()
	key, status, network := describeCollection(folder)
	n.mu.Lock()
	global, generation := n.global, n.generation
	if n.built != nil && key == n.layerKey {
		built, layer := n.built, n.layer
		layer.GlobalError = n.failure
		n.mu.Unlock()
		return built, layer
	}
	n.mu.Unlock()
	built, layer := n.build(folder, status, network, global)
	n.mu.Lock()
	defer n.mu.Unlock()
	if n.generation == generation {
		n.layerKey, n.layer, n.built = key, layer, built
	}
	layer.GlobalError = n.failure
	return built, layer
}

func (n *Network) useGlobal(config engine.NetworkConfig) {
	n.mu.Lock()
	defer n.mu.Unlock()
	n.global, n.built, n.failure = config, nil, ""
	n.generation++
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
	n.generation++
}
