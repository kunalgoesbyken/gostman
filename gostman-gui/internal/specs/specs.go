package specs

import (
	"github.com/kunalgoesbyken/gostman/openapi"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/network"
)

type Specs struct {
	core *core.Core
	net  *network.Network
	coll *collection.Collection
}

func New(app *core.Core, net *network.Network, coll *collection.Collection) *Specs {
	return &Specs{core: app, net: net, coll: coll}
}

func (s *Specs) options() openapi.Options {
	return openapi.Options{Policy: s.net.Policy(), AllowFiles: s.coll.IsTrusted()}
}
