package requests

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
)

func (m *Mcp) DescribeMcp(target mcpclient.Target) (mcpclient.Catalog, error) {
	return mcpclient.Describe(m.core.Context(), target, m.mcpPolicy())
}

func (m *Mcp) InvokeMcp(id string, call mcpclient.Call) engine.Response {
	ctx, release := m.core.Tracked(id, 0)
	defer release()

	return mcpclient.Invoke(ctx, call, m.mcpPolicy())
}

func (m *Mcp) DiscoverMcpAuthorization(query mcpclient.AuthQuery) mcpclient.AuthPlan {
	return mcpclient.DiscoverAuthorization(m.core.Context(), query, m.net.Policy())
}

func (m *Mcp) mcpPolicy() engine.Policy {
	policy := m.net.Policy()
	policy.RunCommands = m.coll.IsTrusted()
	return policy
}
