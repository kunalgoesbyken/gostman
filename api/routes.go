package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"

	"github.com/kunalgoesbyken/gostman/deeplink"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/openapi/diff"
	"github.com/kunalgoesbyken/gostman/openapi/lint"
	"github.com/kunalgoesbyken/gostman/scan"
)

type route struct {
	param string
	value string
	serve http.HandlerFunc
}

func (c route) matches(query url.Values) bool {
	switch {
	case c.param == "":
		return true
	case c.value == "":
		return query.Has(c.param)
	default:
		return query.Get(c.param) == c.value
	}
}

func decode[T any](r *http.Request) (T, error) {
	var value T
	err := json.NewDecoder(r.Body).Decode(&value)
	return value, err
}

func serveJSON[Q, R any](failed func(error) R, run func(context.Context, Q) R) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		query, err := decode[Q](r)
		if err != nil {
			writeJSON(w, failed(err))
			return
		}
		writeJSON(w, run(r.Context(), query))
	}
}

func errorText[R any](reply func(string) R) func(error) R {
	return func(err error) R { return reply(err.Error()) }
}

func prefixed[R any](prefix string, reply func(string) R) func(error) R {
	return func(err error) R { return reply(prefix + err.Error()) }
}

func (s *server) routeTable() []route {
	return []route{
		{param: "sse", serve: s.streamEvents},
		{param: "grpc", value: actionDescribe, serve: serveJSON(errorText(func(text string) describeResult { return describeResult{Error: text} }), s.describeGrpc)},
		{param: "grpc", value: actionInvoke, serve: serveJSON(unreadable, s.invokeGrpc)},
		{param: "mcp", value: actionDescribe, serve: serveJSON(errorText(func(text string) catalogResult { return catalogResult{Error: text} }), s.describeMcp)},
		{param: "mcp", value: actionInvoke, serve: serveJSON(unreadable, s.invokeMcp)},
		{param: "mcp", value: actionAuth, serve: serveJSON(mcpAuthFailure, s.discoverMcpAuthorization)},
		{param: "proxytest", serve: serveJSON(prefixed("the proxy test could not be read: ", func(text string) engine.ProxyProbe {
			return engine.ProxyProbe{Stage: engine.ProbeInvalid, Failed: true, Text: text}
		}), s.testProxy)},
		{param: "openapi", serve: serveJSON(errorText(func(text string) openapi.Reply { return openapi.Reply{Error: text} }), s.readOpenAPI)},
		{param: "link", serve: serveJSON(errorText(func(text string) deeplink.Reply { return deeplink.Reply{Error: text} }), fetchLink)},
		{param: "lint", serve: serveJSON(errorText(func(text string) lint.Reply { return lint.Reply{Error: text} }), s.lintSpec)},
		{param: "diff", serve: serveJSON(errorText(func(text string) diff.Reply { return diff.Reply{Error: text} }), s.diffSpecs)},
		{param: "import", serve: s.writeImport},
		{param: "scan", serve: serveJSON(func(error) scan.Reply { return scan.Reply{Error: "the collection could not be read"} }, scanSecrets)},
		{param: "curl", serve: serveJSON(errorText(func(text string) curlResult { return curlResult{Error: text} }), parseCurl)},
		{param: "prepare", serve: serveJSON(errorText(func(text string) prepareResult { return prepareResult{Error: text} }), prepare)},
		{param: "expand", serve: serveJSON(errorText(func(text string) expandResult { return expandResult{Error: text} }), expandTexts)},
		{param: "oauth", value: actionStart, serve: serveJSON(errorText(func(text string) authorizationResult { return authorizationResult{Error: text} }), startAuthorization)},
		{param: "oauth", value: actionToken, serve: serveJSON(prefixed("the token request could not be read: ", func(text string) engine.Token { return engine.Token{Error: text} }), s.fetchToken)},
		{param: "oauth", value: actionDevice, serve: serveJSON(prefixed("the device sign-in request could not be read: ", func(text string) engine.DeviceAuthorization {
			return engine.DeviceAuthorization{Error: text}
		}), s.startDeviceAuthorization)},
		{param: "oauth", value: actionDiscover, serve: serveJSON(prefixed("the discovery request could not be read: ", func(text string) engine.Discovery { return engine.Discovery{Error: text} }), s.discoverIssuer)},
		{serve: serveJSON(unreadable, s.sendRequest)},
	}
}

func mcpAuthFailure(err error) mcpclient.AuthPlan {
	return mcpclient.AuthPlan{Steps: []mcpclient.AuthStep{{Step: mcpclient.StepProbe, Outcome: mcpclient.OutcomeFailed, Detail: err.Error()}}}
}
