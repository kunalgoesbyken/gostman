package webapi

import (
	"context"
	"net/http"

	"github.com/kunalgoesbyken/gostman/deeplink"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/openapi/diff"
	"github.com/kunalgoesbyken/gostman/openapi/lint"
	"github.com/kunalgoesbyken/gostman/rpc"
	"github.com/kunalgoesbyken/gostman/scan"
)

type prepareResult struct {
	Prepared *engine.Prepared `json:"prepared,omitempty"`
	Error    string           `json:"error,omitempty"`
}

type authorizationPayload struct {
	Config    engine.OAuth2 `json:"config"`
	Variables string        `json:"variables"`
}

type authorizationResult struct {
	Authorization *engine.Authorization `json:"authorization,omitempty"`
	Error         string                `json:"error,omitempty"`
}

type expandPayload struct {
	Texts     []string `json:"texts"`
	Variables string   `json:"variables"`
}

type expandResult struct {
	Texts []string `json:"texts,omitempty"`
	Error string   `json:"error,omitempty"`
}

type proxyTestPayload struct {
	Proxy     engine.Proxy `json:"proxy"`
	Target    string       `json:"target"`
	Variables string       `json:"variables"`
}

type curlPayload struct {
	Command string `json:"command"`
}

type curlResult struct {
	Request   *engine.Request   `json:"request,omitempty"`
	Notices   []locales.Message `json:"notices,omitempty"`
	Others    int               `json:"others,omitempty"`
	Error     string            `json:"error,omitempty"`
	Localized *locales.Message  `json:"localized,omitempty"`
}

type linkPayload struct {
	URL string `json:"url"`
}

type describeResult struct {
	Schema    *rpc.Schema      `json:"schema,omitempty"`
	Error     string           `json:"error,omitempty"`
	Kind      string           `json:"kind,omitempty"`
	Localized *locales.Message `json:"localized,omitempty"`
}

type catalogResult struct {
	Catalog   *mcpclient.Catalog `json:"catalog,omitempty"`
	Error     string             `json:"error,omitempty"`
	Kind      string             `json:"kind,omitempty"`
	Localized *locales.Message   `json:"localized,omitempty"`
}

func prepare(_ context.Context, request engine.Request) prepareResult {
	prepared, err := engine.Prepare(request)
	if err != nil {
		return prepareResult{Error: err.Error()}
	}
	return prepareResult{Prepared: &prepared}
}

func expandTexts(_ context.Context, payload expandPayload) expandResult {
	texts, err := engine.ExpandTexts(payload.Texts, payload.Variables)
	if err != nil {
		return expandResult{Error: err.Error()}
	}
	return expandResult{Texts: texts}
}

func scanSecrets(_ context.Context, query scan.Query) scan.Reply {
	return scan.Handle(query)
}

func parseCurl(_ context.Context, payload curlPayload) curlResult {
	pasted, err := engine.ReadCurlPaste(payload.Command)
	if err != nil {
		return curlResult{Error: err.Error(), Localized: locales.Whole(err)}
	}
	return curlResult{Request: &pasted.Request, Notices: pasted.Notices, Others: pasted.Others}
}

func (s *server) readOpenAPI(ctx context.Context, query openapi.Query) openapi.Reply {
	query.Source.Path = ""
	reply := openapi.Handle(ctx, query, openapi.Options{Policy: s.policy, MaxBytes: maxOpenAPIBytes, MaxRefs: maxOpenAPIRefs})
	return capped(reply, openapi.Reply{Error: "the answer is too large for the web app, so it is read in smaller parts"})
}

func (s *server) lintSpec(ctx context.Context, query lint.Query) lint.Reply {
	query.Source = openapi.Source{Text: query.Source.Text, URL: query.Source.URL}
	reply := lint.Handle(ctx, query, openapi.Options{Policy: s.policy, MaxBytes: maxOpenAPIBytes})
	return capped(reply, lint.Reply{Error: "the findings are too many to show in the web app"})
}

func (s *server) diffSpecs(ctx context.Context, query diff.Query) diff.Reply {
	query.Old = openapi.Source{Text: query.Old.Text, URL: query.Old.URL}
	query.New = openapi.Source{Text: query.New.Text, URL: query.New.URL}
	ctx, cancel := context.WithTimeout(ctx, diffTimeLimit)
	defer cancel()
	reply := diff.Handle(ctx, query, openapi.Options{Policy: s.policy, MaxBytes: maxOpenAPIBytes})
	return capped(reply, diff.Reply{Error: "the changes are too many to show in the web app"})
}

func (s *server) runImport(r *http.Request) importer.Reply {
	query, err := decode[importer.Query](r)
	if err != nil {
		return importer.Reply{Error: err.Error()}
	}
	config := importer.Config{
		OpenAPI:  openapi.Options{Policy: s.policy, MaxBytes: maxImportBytes, MaxRefs: maxOpenAPIRefs},
		MaxBytes: maxImportBytes,
		MaxItems: importer.ItemsFor(maxImportReplyBytes),
	}
	return importer.Handle(r.Context(), query, config)
}

func fetchLink(ctx context.Context, payload linkPayload) deeplink.Reply {
	return deeplink.Fetch(ctx, payload.URL, maxLinkBytes, nil)
}

func startAuthorization(_ context.Context, payload authorizationPayload) authorizationResult {
	started, err := engine.StartAuthorization(payload.Config, payload.Variables)
	if err != nil {
		return authorizationResult{Error: err.Error()}
	}
	return authorizationResult{Authorization: &started}
}

func (s *server) testProxy(ctx context.Context, payload proxyTestPayload) engine.ProxyProbe {
	return s.policy.TestProxy(ctx, payload.Proxy, payload.Target, payload.Variables)
}

func (s *server) fetchToken(ctx context.Context, exchange engine.TokenExchange) engine.Token {
	return engine.FetchToken(ctx, exchange, s.policy)
}

func (s *server) startDeviceAuthorization(ctx context.Context, exchange engine.TokenExchange) engine.DeviceAuthorization {
	return engine.StartDeviceAuthorization(ctx, exchange, s.policy)
}

func (s *server) discoverIssuer(ctx context.Context, query engine.DiscoveryQuery) engine.Discovery {
	return engine.Discover(ctx, query, s.policy)
}

func (s *server) describeGrpc(ctx context.Context, target rpc.Target) describeResult {
	schema, err := rpc.Describe(ctx, target, s.policy)
	if err != nil {
		return describeResult{Error: err.Error(), Kind: engine.KindOf(err), Localized: locales.Whole(err)}
	}
	return describeResult{Schema: &schema}
}

func (s *server) invokeGrpc(ctx context.Context, call rpc.Call) engine.Response {
	return rpc.Invoke(ctx, call, s.policy)
}

func (s *server) describeMcp(ctx context.Context, target mcpclient.Target) catalogResult {
	catalog, err := mcpclient.Describe(ctx, target, s.policy)
	if err != nil {
		return catalogResult{Error: err.Error(), Kind: engine.KindOf(err), Localized: locales.Whole(err)}
	}
	return catalogResult{Catalog: &catalog}
}

func (s *server) invokeMcp(ctx context.Context, call mcpclient.Call) engine.Response {
	return mcpclient.Invoke(ctx, call, s.policy)
}

func (s *server) discoverMcpAuthorization(ctx context.Context, query mcpclient.AuthQuery) mcpclient.AuthPlan {
	return mcpclient.DiscoverAuthorization(ctx, query, s.policy)
}

func mcpAuthFailure(err error) mcpclient.AuthPlan {
	return mcpclient.AuthPlan{Steps: []mcpclient.AuthStep{{Step: mcpclient.StepProbe, Outcome: mcpclient.OutcomeFailed, Detail: err.Error()}}}
}
