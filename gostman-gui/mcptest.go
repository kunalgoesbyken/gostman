package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
)

func (a *App) DescribeMcp(target mcpclient.Target) (mcpclient.Catalog, error) {
	return mcpclient.Describe(a.context(), target, a.mcpPolicy())
}

func (a *App) InvokeMcp(id string, call mcpclient.Call) engine.Response {
	ctx, release := a.tracked(id, 0)
	defer release()

	return mcpclient.Invoke(ctx, call, a.mcpPolicy())
}

func (a *App) DiscoverMcpAuthorization(query mcpclient.AuthQuery) mcpclient.AuthPlan {
	return mcpclient.DiscoverAuthorization(a.context(), query, a.policy())
}

func (a *App) mcpPolicy() engine.Policy {
	policy := a.policy()
	policy.RunCommands = isTrustedHere()
	return policy
}
