package webapi

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"log"
	"mime"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/deeplink"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/openapi/diff"
	"github.com/kunalgoesbyken/gostman/openapi/lint"
	"github.com/kunalgoesbyken/gostman/rpc"
	"github.com/kunalgoesbyken/gostman/scan"
)

const (
	maxRequestBytes      = 14 << 20
	maxProxiedReplyBytes = 3 << 20
	maxReplyBytes        = 4_400_000
	maxOpenAPIBytes      = openapi.DefaultMaxBytes
	maxImportBytes       = 10 << 20
	maxImportReplyBytes  = 40 << 20
	gzipReplyFloor       = 1 << 20
	maxLinkBytes         = 4 << 20
	maxOpenAPIRefs       = 10
	base64Block          = 4
)

const ProxyPath = "/api/proxy"

const replyTooLarge = "the response and its headers are too large for the hosted relay to return; use a local relay or the desktop app to get the full response"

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

var Hosted = sync.OnceValue(func() http.Handler {
	hostedServer := newServer(Policy, hostedAdmission(newLimiter(clientRequestsPerWindow, rateWindow)))
	hostedServer.replyLimit = maxReplyBytes
	return hostedServer
})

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

func capped[R any](reply, tooLarge R) R {
	if encoded, err := encodeJSON(reply); err == nil && len(encoded) > maxReplyBytes {
		return tooLarge
	}
	return reply
}

func unreadable(err error) engine.Response {
	return engine.Failure(engine.ErrorConfig, "the request could not be read: "+err.Error())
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

func (s *server) writeImport(w http.ResponseWriter, r *http.Request) {
	reply := s.runImport(r)
	encoded, err := json.Marshal(reply)
	if err == nil && len(encoded) > maxImportReplyBytes {
		encoded, err = json.Marshal(importer.Reply{Error: "the result is too large for the web app"})
	}
	if err != nil {
		log.Printf("proxy: failed to encode import reply: %v", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", engine.ContentTypeJSON)
	if len(encoded) > gzipReplyFloor && acceptsGzip(r) {
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Add("Vary", "Accept-Encoding")
		compressor := gzip.NewWriter(w)
		if _, err := compressor.Write(append(encoded, '\n')); err != nil {
			log.Printf("proxy: failed to write response: %v", err)
		}
		if err := compressor.Close(); err != nil {
			log.Printf("proxy: failed to write response: %v", err)
		}
		return
	}
	if _, err := w.Write(append(encoded, '\n')); err != nil {
		log.Printf("proxy: failed to write response: %v", err)
	}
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

func limitRequestBody(w http.ResponseWriter, r *http.Request) bool {
	body := http.MaxBytesReader(w, r.Body, maxRequestBytes)
	switch strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Encoding"))) {
	case "", "identity":
		r.Body = body
		return true
	case "gzip":
		unpacked, err := gzip.NewReader(body)
		if err != nil {
			http.Error(w, "the request body is not valid gzip", http.StatusBadRequest)
			return false
		}
		r.Body = struct {
			io.Reader
			io.Closer
		}{http.MaxBytesReader(w, io.NopCloser(unpacked), maxRequestBytes), body}
		r.Header.Del("Content-Encoding")
		return true
	default:
		http.Error(w, "unsupported content encoding", http.StatusUnsupportedMediaType)
		return false
	}
}

func acceptsGzip(r *http.Request) bool {
	for _, header := range r.Header.Values("Accept-Encoding") {
		for _, item := range strings.Split(header, ",") {
			name, parameters, _ := strings.Cut(item, ";")
			if !strings.EqualFold(strings.TrimSpace(name), "gzip") {
				continue
			}
			return strings.ReplaceAll(strings.ToLower(parameters), " ", "") != "q=0"
		}
	}
	return false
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

func encodeJSON(payload any) ([]byte, error) {
	var encoded bytes.Buffer
	encoder := json.NewEncoder(&encoded)
	encoder.SetEscapeHTML(false)
	err := encoder.Encode(payload)
	return encoded.Bytes(), err
}

func writeJSON(w http.ResponseWriter, payload any) {
	encoded, err := encodeJSON(payload)
	writeEncoded(w, encoded, err)
}

func writeEncoded(w http.ResponseWriter, encoded []byte, err error) {
	if err != nil {
		log.Printf("proxy: failed to encode response: %v", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", engine.ContentTypeJSON)
	if _, err := w.Write(encoded); err != nil {
		log.Printf("proxy: failed to write response: %v", err)
	}
}

func (s *server) writeReply(w http.ResponseWriter, response engine.Response) {
	encoded, err := encodeJSON(response)
	if err == nil && s.replyLimit > 0 && len(encoded) > s.replyLimit {
		encoded, err = fitReply(response, s.replyLimit)
	}
	writeEncoded(w, encoded, err)
}

func fitReply(response engine.Response, limit int) ([]byte, error) {
	response = response.Undecoded()
	for _, candidate := range []engine.Response{response, withoutEchoes(response)} {
		encoded, err := encodeJSON(candidate)
		if err != nil || len(encoded) <= limit {
			return encoded, err
		}
		if shorter, err := encodeJSON(withShorterBody(candidate, len(encoded)-limit)); err != nil || len(shorter) <= limit {
			return shorter, err
		}
	}
	return encodeJSON(engine.Failure(engine.ErrorInternal, replyTooLarge))
}

func withoutEchoes(response engine.Response) engine.Response {
	response.Timeline, response.Sent, response.Request = nil, nil, nil
	return response
}

func withShorterBody(response engine.Response, excess int) engine.Response {
	keep := max(0, len(response.Body)-excess)
	if response.BodyEncoding == engine.EncodingBase64 {
		keep -= keep % base64Block
	} else {
		for keep > 0 && !utf8.RuneStart(response.Body[keep]) {
			keep--
		}
	}
	response.Body, response.Truncated = response.Body[:keep], true
	if kept, err := response.BodyBytes(); err == nil {
		response.Size = int64(len(kept))
	}
	return response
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

func mcpAuthFailure(err error) mcpclient.AuthPlan {
	return mcpclient.AuthPlan{Steps: []mcpclient.AuthStep{{Step: mcpclient.StepProbe, Outcome: mcpclient.OutcomeFailed, Detail: err.Error()}}}
}

const (
	clientRequestsPerWindow = 120
	rateWindow              = time.Minute
	maxTrackedClients       = 10000
)

type limiter struct {
	mu        sync.Mutex
	limit     int
	window    time.Duration
	windowEnd time.Time
	counts    map[string]int
}

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{limit: limit, window: window, counts: make(map[string]int)}
}

func (l *limiter) allow(key string) (time.Duration, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if now.After(l.windowEnd) {
		clear(l.counts)
		l.windowEnd = now.Add(l.window)
	}
	wait := l.windowEnd.Sub(now)
	count, tracked := l.counts[key]
	if count >= l.limit {
		return wait, false
	}
	if !tracked && len(l.counts) >= maxTrackedClients {
		for evicted := range l.counts {
			delete(l.counts, evicted)
			break
		}
	}
	l.counts[key] = count + 1
	return wait, true
}

func hostedAdmission(l *limiter) func(http.ResponseWriter, *http.Request) bool {
	return func(w http.ResponseWriter, r *http.Request) bool {
		if isLocalPeer(r) {
			return true
		}
		if !isBrowser(r) {
			http.Error(w, "the hosted relay answers the web app in a browser only", http.StatusForbidden)
			return false
		}
		wait, allowed := l.allow(clientKey(r))
		if allowed {
			return true
		}
		w.Header().Set("Retry-After", strconv.Itoa(int((wait+time.Second-1)/time.Second)))
		http.Error(w, "too many requests, try again shortly", http.StatusTooManyRequests)
		return false
	}
}

func isBrowser(r *http.Request) bool {
	return r.Header.Get("Origin") != "" || r.Header.Get("Sec-Fetch-Site") != ""
}

func isLocalPeer(r *http.Request) bool {
	return r.Header.Get("X-Forwarded-For") == "" && loopback.IsHost(r.RemoteAddr)
}

func clientKey(r *http.Request) string {
	if forwarded, _, _ := strings.Cut(r.Header.Get("X-Forwarded-For"), ","); strings.TrimSpace(forwarded) != "" {
		return strings.TrimSpace(forwarded)
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
