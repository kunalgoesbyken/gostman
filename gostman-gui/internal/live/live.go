package live

import (
	"gostman-gui/internal/core"
	"gostman-gui/internal/network"
)

type Sockets struct {
	core *core.Core
	net  *network.Network
}

func NewSockets(app *core.Core, net *network.Network) *Sockets {
	return &Sockets{core: app, net: net}
}

type GrpcStream struct {
	core *core.Core
	net  *network.Network
}

func NewGrpcStream(app *core.Core, net *network.Network) *GrpcStream {
	return &GrpcStream{core: app, net: net}
}

type Streams struct {
	core *core.Core
	net  *network.Network
}

func NewStreams(app *core.Core, net *network.Network) *Streams {
	return &Streams{core: app, net: net}
}

type Live struct {
	sockets *Sockets
	grpc    *GrpcStream
}

func New(sockets *Sockets, grpc *GrpcStream) *Live {
	return &Live{sockets: sockets, grpc: grpc}
}

func (l *Live) CloseSockets() {
	l.sockets.closeSockets()
}

func (l *Live) CancelStreams() {
	l.grpc.cancelLiveStreams()
}
