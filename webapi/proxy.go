package webapi

import (
	"context"
	"encoding/json"
	"mime"
	"net/http"
	"net/url"
	"time"

	"github.com/kunalgoesbyken/gostman/deeplink"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/openapi/diff"
	"github.com/kunalgoesbyken/gostman/openapi/lint"
	"github.com/kunalgoesbyken/gostman/scan"
)

const ProxyPath = "/api/proxy"

const (
	maxSendTimeout    = 30 * time.Second
	maxStreamDuration = 50 * time.Second
	minStreamRetry    = time.Second
	diffTimeLimit     = 20 * time.Second
)

const (
	actionDescribe = "describe"
	actionInvoke   = "invoke"
	actionAuth     = "auth"
	actionStart    = "start"
	actionToken    = "token"
	actionDevice   = "device"
	actionDiscover = "discover"
)

func relayNetwork() *engine.Network {
	network, err := engine.NewNetwork(engine.NetworkConfig{ProxyMode: engine.ProxySystem, Advice: engine.RelayAdvice})
	if err != nil {
		return nil
	}
	return network
}

var Policy = engine.Policy{
	BlockPrivate:      true,
	Network:           relayNetwork(),
	RecordBody:        true,
	MaxResponseBytes:  maxProxiedReplyBytes,
	MaxTimeout:        maxSendTimeout,
	MaxStreamDuration: maxStreamDuration,
	MinStreamRetry:    minStreamRetry,
}

type server struct {
	policy     engine.Policy
	admit      func(http.ResponseWriter, *http.Request) bool
	routes     []route
	replyLimit int
}

func NewHandler(policy engine.Policy) http.Handler {
	return newServer(policy, admitAll)
}

func newServer(policy engine.Policy, admit func(http.ResponseWriter, *http.Request) bool) *server {
	s := &server{policy: policy, admit: admit}
	s.routes = s.routeTable()
	return s
}

func admitAll(http.ResponseWriter, *http.Request) bool {
	return true
}

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if !isSameOriginJSON(r) {
		http.Error(w, "cross-site requests are not allowed", http.StatusForbidden)
		return
	}
	if !s.admit(w, r) || !limitRequestBody(w, r) {
		return
	}
	query := r.URL.Query()
	for _, candidate := range s.routes {
		if candidate.matches(query) {
			candidate.serve(w, r)
			return
		}
	}
}

func isSameOriginJSON(r *http.Request) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != engine.ContentTypeJSON {
		return false
	}
	if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" && site != "none" {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	parsed, err := url.Parse(origin)
	return err == nil && parsed.Host == publicHost(r)
}

func publicHost(r *http.Request) string {
	if forwarded := r.Header.Get("X-Forwarded-Host"); forwarded != "" {
		return forwarded
	}
	return r.Host
}

func (s *server) sendRequest(ctx context.Context, request engine.Request) engine.Response {
	return engine.MarkProxied(engine.Send(ctx, request, s.policy))
}

func (s *server) streamEvents(w http.ResponseWriter, r *http.Request) {
	s.streamMessages(w, r, func(request engine.Request, write func([]engine.StreamMessage)) engine.Response {
		return engine.Stream(r.Context(), request, s.policy, write)
	})
}

func (s *server) sendLive(w http.ResponseWriter, r *http.Request) {
	s.streamMessages(w, r, func(request engine.Request, write func([]engine.StreamMessage)) engine.Response {
		return engine.MarkProxied(engine.SendLive(r.Context(), request, s.policy, write))
	})
}

func (s *server) streamMessages(w http.ResponseWriter, r *http.Request, run func(engine.Request, func([]engine.StreamMessage)) engine.Response) {
	request, err := decode[engine.Request](r)
	if err != nil {
		writeJSON(w, unreadable(err))
		return
	}
	w.Header().Set("Content-Type", "application/x-ndjson")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("X-Accel-Buffering", "no")

	encoder := json.NewEncoder(w)
	controller := http.NewResponseController(w)
	write := func(batch []engine.StreamMessage) {
		for _, message := range batch {
			if err := encoder.Encode(message); err != nil {
				return
			}
		}
		controller.Flush()
	}
	response := run(request, write)
	write([]engine.StreamMessage{{Kind: engine.StreamResponse, Response: &response}})
}

func unreadable(err error) engine.Response {
	return engine.Failure(engine.ErrorConfig, "the request could not be read: "+err.Error())
}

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

func serveReply[Q any](s *server, failed func(error) engine.Response, run func(context.Context, Q) engine.Response) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		query, err := decode[Q](r)
		if err != nil {
			s.writeReply(w, failed(err))
			return
		}
		s.writeReply(w, run(r.Context(), query))
	}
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
		{param: "live", serve: s.sendLive},
		{param: "grpc", value: actionDescribe, serve: serveJSON(errorText(func(text string) describeResult { return describeResult{Error: text} }), s.describeGrpc)},
		{param: "grpc", value: actionInvoke, serve: serveReply(s, unreadable, s.invokeGrpc)},
		{param: "mcp", value: actionDescribe, serve: serveJSON(errorText(func(text string) catalogResult { return catalogResult{Error: text} }), s.describeMcp)},
		{param: "mcp", value: actionInvoke, serve: serveReply(s, unreadable, s.invokeMcp)},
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
		{serve: serveReply(s, unreadable, s.sendRequest)},
	}
}
