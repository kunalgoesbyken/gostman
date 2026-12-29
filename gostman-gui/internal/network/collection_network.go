package network

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
)

type CollectionNetwork struct {
	Proxy        string                     `json:"proxy"`
	NoProxy      string                     `json:"noProxy"`
	CA           string                     `json:"ca"`
	Resolve      []string                   `json:"resolve"`
	IPVersion    string                     `json:"ipVersion"`
	Certificates []appdata.CertificateFiles `json:"certificates"`
	Active       bool                       `json:"active"`
	Restricted   bool                       `json:"restricted"`
	Error        string                     `json:"error"`
	GlobalError  string                     `json:"globalError"`
}

func describeCollection(folder *workspace.Workspace) (string, CollectionNetwork, workspace.Network) {
	if folder == nil {
		return "", CollectionNetwork{}, workspace.Network{}
	}
	network, err := folder.Network()
	trusted := collection.TrustedFolder(folder.Root())
	status := CollectionNetwork{Proxy: network.Proxy, NoProxy: network.NoProxy, CA: network.CA, Resolve: network.Resolve, IPVersion: network.IPVersion, Restricted: !trusted}
	if err != nil {
		status.Error = err.Error()
	}
	encoded, _ := json.Marshal(network)
	return strings.Join([]string{folder.Root(), string(encoded), status.Error, strconv.FormatBool(trusted)}, "\n"), status, network
}
