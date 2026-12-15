package handler

import (
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"log"
	"mime"
	"net/http"
	"net/url"
	"strings"
	"time"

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

const (
	maxRequestBytes      = 14 << 20
	maxOpenAPIReplyBytes = 4 << 20
	maxOpenAPIRefs       = 10
	maxOpenAPIBytes      = openapi.DefaultMaxBytes
	maxImportBytes       = 10 << 20
	maxImportReplyBytes  = 40 << 20
	gzipReplyFloor       = 1 << 20
	maxLinkBytes         = 4 << 20

	actionDescribe = "describe"
	actionInvoke   = "invoke"
	actionAuth     = "auth"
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
	MaxResponseBytes:  3 << 20,
	MaxTimeout:        30 * time.Second,
	MaxStreamDuration: 60 * time.Second,
	MinStreamRetry:    time.Second,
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
	Request   *engine.Request  `json:"request,omitempty"`
	Error     string           `json:"error,omitempty"`
	Localized *locales.Message `json:"localized,omitempty"`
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

func Handler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if !isSameOriginJSON(r) {
		http.Error(w, "cross-site requests are not allowed", http.StatusForbidden)
		return
	}
	if !limitRequestBody(w, r) {
		return
	}

	query := r.URL.Query()
	switch {
	case query.Has("sse"):
		streamEvents(w, r)
	case query.Get("grpc") == actionDescribe:
		writeJSON(w, describeGrpc(r))
	case query.Get("grpc") == actionInvoke:
		writeJSON(w, invokeGrpc(r))
	case query.Get("mcp") == actionDescribe:
		writeJSON(w, describeMcp(r))
	case query.Get("mcp") == actionInvoke:
		writeJSON(w, invokeMcp(r))
	case query.Get("mcp") == actionAuth:
		writeJSON(w, discoverMcpAuthorization(r))
	case query.Has("proxytest"):
		writeJSON(w, testProxy(r))
	case query.Has("openapi"):
		writeJSON(w, readOpenAPI(r))
	case query.Has("link"):
		writeJSON(w, fetchLink(r))
	case query.Has("lint"):
		writeJSON(w, lintSpec(r))
	case query.Has("diff"):
		writeJSON(w, diffSpecs(r))
	case query.Has("import"):
		writeImport(w, r)
	case query.Has("scan"):
		writeJSON(w, scanSecrets(r))
	case query.Has("curl"):
		writeJSON(w, parseCurl(r))
	case query.Has("prepare"):
		writeJSON(w, prepare(r))
	case query.Has("expand"):
		writeJSON(w, expandTexts(r))
	case query.Get("oauth") == "start":
		writeJSON(w, startAuthorization(r))
	case query.Get("oauth") == "token":
		writeJSON(w, fetchToken(r))
	case query.Get("oauth") == "device":
		writeJSON(w, startDeviceAuthorization(r))
	case query.Get("oauth") == "discover":
		writeJSON(w, discoverIssuer(r))
	default:
		writeJSON(w, send(r))
	}
}

func isSameOriginJSON(r *http.Request) bool {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "application/json" {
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

func send(r *http.Request) engine.Response {
	var request engine.Request
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		return engine.Failure(engine.ErrorConfig, "the request could not be read: "+err.Error())
	}
	return engine.MarkProxied(engine.Send(r.Context(), request, Policy))
}

func streamEvents(w http.ResponseWriter, r *http.Request) {
	var request engine.Request
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		writeJSON(w, engine.Failure(engine.ErrorConfig, "the request could not be read: "+err.Error()))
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
	response := engine.Stream(r.Context(), request, Policy, write)
	write([]engine.StreamMessage{{Kind: engine.StreamResponse, Response: &response}})
}

func prepare(r *http.Request) prepareResult {
	var request engine.Request
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		return prepareResult{Error: err.Error()}
	}
	prepared, err := engine.Prepare(request)
	if err != nil {
		return prepareResult{Error: err.Error()}
	}
	return prepareResult{Prepared: &prepared}
}

func expandTexts(r *http.Request) expandResult {
	var payload expandPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		return expandResult{Error: err.Error()}
	}
	texts, err := engine.ExpandTexts(payload.Texts, payload.Variables)
	if err != nil {
		return expandResult{Error: err.Error()}
	}
	return expandResult{Texts: texts}
}

func scanSecrets(r *http.Request) scan.Reply {
	var query scan.Query
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return scan.Reply{Error: "the collection could not be read"}
	}
	return scan.Handle(query)
}

func parseCurl(r *http.Request) curlResult {
	var payload curlPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		return curlResult{Error: err.Error()}
	}
	request, err := engine.ParseCurl(payload.Command)
	if err != nil {
		return curlResult{Error: err.Error(), Localized: locales.Whole(err)}
	}
	return curlResult{Request: &request}
}

func readOpenAPI(r *http.Request) openapi.Reply {
	var query openapi.Query
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return openapi.Reply{Error: err.Error()}
	}
	query.Source.Path = ""
	reply := openapi.Handle(r.Context(), query, openapi.Options{Policy: Policy, MaxBytes: maxOpenAPIBytes, MaxRefs: maxOpenAPIRefs})
	if encoded, err := json.Marshal(reply); err == nil && len(encoded) > maxOpenAPIReplyBytes {
		return openapi.Reply{Error: "the answer is too large for the web app, so it is read in smaller parts"}
	}
	return reply
}

func lintSpec(r *http.Request) lint.Reply {
	var query lint.Query
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return lint.Reply{Error: err.Error()}
	}
	query.Source = openapi.Source{Text: query.Source.Text, URL: query.Source.URL}
	reply := lint.Handle(r.Context(), query, openapi.Options{Policy: Policy, MaxBytes: maxOpenAPIBytes})
	if encoded, err := json.Marshal(reply); err == nil && len(encoded) > maxOpenAPIReplyBytes {
		return lint.Reply{Error: "the findings are too many to show in the web app"}
	}
	return reply
}

const diffTimeLimit = 20 * time.Second

func diffSpecs(r *http.Request) diff.Reply {
	var query diff.Query
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return diff.Reply{Error: err.Error()}
	}
	query.Old = openapi.Source{Text: query.Old.Text, URL: query.Old.URL}
	query.New = openapi.Source{Text: query.New.Text, URL: query.New.URL}
	ctx, cancel := context.WithTimeout(r.Context(), diffTimeLimit)
	defer cancel()
	reply := diff.Handle(ctx, query, openapi.Options{Policy: Policy, MaxBytes: maxOpenAPIBytes})
	if encoded, err := json.Marshal(reply); err == nil && len(encoded) > maxOpenAPIReplyBytes {
		return diff.Reply{Error: "the changes are too many to show in the web app"}
	}
	return reply
}

func writeImport(w http.ResponseWriter, r *http.Request) {
	reply := runImport(r)
	encoded, err := json.Marshal(reply)
	if err == nil && len(encoded) > maxImportReplyBytes {
		encoded, err = json.Marshal(importer.Reply{Error: "the result is too large for the web app"})
	}
	if err != nil {
		log.Printf("proxy: failed to encode import reply: %v", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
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

func runImport(r *http.Request) importer.Reply {
	var query importer.Query
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return importer.Reply{Error: err.Error()}
	}
	config := importer.Config{
		OpenAPI:  openapi.Options{Policy: Policy, MaxBytes: maxImportBytes, MaxRefs: maxOpenAPIRefs},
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

func fetchLink(r *http.Request) deeplink.Reply {
	var payload struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		return deeplink.Reply{Error: err.Error()}
	}
	return deeplink.Fetch(r.Context(), payload.URL, maxLinkBytes)
}

func startAuthorization(r *http.Request) authorizationResult {
	var payload authorizationPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		return authorizationResult{Error: err.Error()}
	}
	started, err := engine.StartAuthorization(payload.Config, payload.Variables)
	if err != nil {
		return authorizationResult{Error: err.Error()}
	}
	return authorizationResult{Authorization: &started}
}

func testProxy(r *http.Request) engine.ProxyProbe {
	var payload proxyTestPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		return engine.ProxyProbe{Stage: engine.ProbeInvalid, Failed: true, Text: "the proxy test could not be read: " + err.Error()}
	}
	return Policy.TestProxy(r.Context(), payload.Proxy, payload.Target, payload.Variables)
}

func fetchToken(r *http.Request) engine.Token {
	var exchange engine.TokenExchange
	if err := json.NewDecoder(r.Body).Decode(&exchange); err != nil {
		return engine.Token{Error: "the token request could not be read: " + err.Error()}
	}
	return engine.FetchToken(r.Context(), exchange, Policy)
}

func startDeviceAuthorization(r *http.Request) engine.DeviceAuthorization {
	var exchange engine.TokenExchange
	if err := json.NewDecoder(r.Body).Decode(&exchange); err != nil {
		return engine.DeviceAuthorization{Error: "the device sign-in request could not be read: " + err.Error()}
	}
	return engine.StartDeviceAuthorization(r.Context(), exchange, Policy)
}

func discoverIssuer(r *http.Request) engine.Discovery {
	var query engine.DiscoveryQuery
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return engine.Discovery{Error: "the discovery request could not be read: " + err.Error()}
	}
	return engine.Discover(r.Context(), query, Policy)
}

func describeGrpc(r *http.Request) describeResult {
	var target rpc.Target
	if err := json.NewDecoder(r.Body).Decode(&target); err != nil {
		return describeResult{Error: err.Error()}
	}
	schema, err := rpc.Describe(r.Context(), target, Policy)
	if err != nil {
		return describeResult{Error: err.Error(), Kind: engine.KindOf(err), Localized: locales.Whole(err)}
	}
	return describeResult{Schema: &schema}
}

func invokeGrpc(r *http.Request) engine.Response {
	var call rpc.Call
	if err := json.NewDecoder(r.Body).Decode(&call); err != nil {
		return engine.Failure(engine.ErrorConfig, "the request could not be read: "+err.Error())
	}
	return rpc.Invoke(r.Context(), call, Policy)
}

func describeMcp(r *http.Request) catalogResult {
	var target mcpclient.Target
	if err := json.NewDecoder(r.Body).Decode(&target); err != nil {
		return catalogResult{Error: err.Error()}
	}
	catalog, err := mcpclient.Describe(r.Context(), target, Policy)
	if err != nil {
		return catalogResult{Error: err.Error(), Kind: engine.KindOf(err), Localized: locales.Whole(err)}
	}
	return catalogResult{Catalog: &catalog}
}

func invokeMcp(r *http.Request) engine.Response {
	var call mcpclient.Call
	if err := json.NewDecoder(r.Body).Decode(&call); err != nil {
		return engine.Failure(engine.ErrorConfig, "the request could not be read: "+err.Error())
	}
	return mcpclient.Invoke(r.Context(), call, Policy)
}

func discoverMcpAuthorization(r *http.Request) mcpclient.AuthPlan {
	var query mcpclient.AuthQuery
	if err := json.NewDecoder(r.Body).Decode(&query); err != nil {
		return mcpclient.AuthPlan{Steps: []mcpclient.AuthStep{{Step: mcpclient.StepProbe, Outcome: mcpclient.OutcomeFailed, Detail: err.Error()}}}
	}
	return mcpclient.DiscoverAuthorization(r.Context(), query, Policy)
}

func writeJSON(w http.ResponseWriter, payload any) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		log.Printf("proxy: failed to write response: %v", err)
	}
}
