package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/rpc"
)

func (a *App) DescribeGrpc(target rpc.Target) (rpc.Schema, error) {
	return rpc.Describe(a.context(), target, a.sendPolicy())
}

func (a *App) InvokeGrpc(id string, call rpc.Call) engine.Response {
	ctx, release := a.tracked(id, 0)
	defer release()

	return rpc.Invoke(ctx, call, a.sendPolicy())
}
