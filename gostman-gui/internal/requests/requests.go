package requests

import (
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/network"
)

type Requests struct {
	core   *core.Core
	net    *network.Network
	bodies *Bodies
}

func NewRequests(app *core.Core, net *network.Network, bodies *Bodies) *Requests {
	return &Requests{core: app, net: net, bodies: bodies}
}

type OAuth struct {
	core *core.Core
	net  *network.Network
}

func NewOAuth(app *core.Core, net *network.Network) *OAuth {
	return &OAuth{core: app, net: net}
}

type Grpc struct {
	core *core.Core
	net  *network.Network
}

func NewGrpc(app *core.Core, net *network.Network) *Grpc {
	return &Grpc{core: app, net: net}
}

type Mcp struct {
	core *core.Core
	net  *network.Network
	coll *collection.Collection
}

func NewMcp(app *core.Core, net *network.Network, coll *collection.Collection) *Mcp {
	return &Mcp{core: app, net: net, coll: coll}
}
