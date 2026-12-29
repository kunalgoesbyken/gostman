package requests

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/rpc"
)

func (g *Grpc) DescribeGrpc(target rpc.Target) (rpc.Schema, error) {
	return rpc.Describe(g.core.Context(), target, g.net.SendPolicy())
}

func (g *Grpc) InvokeGrpc(id string, call rpc.Call) engine.Response {
	ctx, release := g.core.Tracked(id, 0)
	defer release()

	return rpc.Invoke(ctx, call, g.net.SendPolicy())
}
