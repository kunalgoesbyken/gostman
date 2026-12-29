package specs

import (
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
