package engine

import (
	"bytes"
	"cmp"
	"context"
	"encoding/base64"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/redact"
)

const (
	defaultMaxResponse = 50 << 20
	maxRedirects       = 10
	maxRequestBody     = 10 << 20
	maxSentBody        = 1 << 20
)

var errBodyTooLarge = locales.Errorf(locales.EngineRequestBodyTooLarge, locales.Params{"size": maxRequestBody >> 20})

type Policy struct {
	BlockPrivate      bool
	NoClientCert      bool
	MaxResponseBytes  int64
	MaxTimeout        time.Duration
	NoTimeoutLimit    time.Duration
	Network           *Network
	Permit            func(host string) bool
	RevealSecrets     bool
	MaxStreamDuration time.Duration
	MinStreamRetry    time.Duration
	RunCommands       bool
	ReadFile          FileReader
	OpenFile          FileOpener
	RawSockets        bool
	RecordBody        bool
	AWSProfiles       AWSProfiles
	Kerberos          KerberosProvider
	KerberosRefusal   error
	Chance            *Chance
	ProxyOverrides    bool
	ProxyWithheld     string
}

func (p Policy) fileOpener() FileOpener {
	if p.OpenFile == nil {
		return refusingOpener(errAttachmentsUnavailable)
	}
	return p.OpenFile
}

func (p Policy) fileReader() FileReader {
	if p.ReadFile == nil {
		return refusing(errFilesUnavailable)
	}
	return p.ReadFile
}

func (p Policy) refusal(host string) error {
	if p.Permit == nil || p.Permit(host) {
		return nil
	}
	return locales.Caused(locales.EngineBlockedHostNamed, locales.Params{"host": host}, errHostNotPermitted)
}

func Send(ctx context.Context, r Request, policy Policy) Response {
	started := time.Now()
	response := send(ctx, r, policy, nil)
	response.DurationMs = time.Since(started).Milliseconds()
	return response
}

func SendLean(ctx context.Context, r Request, policy Policy) Response {
	return exchange(ctx, r, policy, nil, nil)
}

func send(ctx context.Context, r Request, policy Policy, live *liveBody) Response {
	timeline := newRecorder(policy.RevealSecrets)
	response := exchange(ctx, r, policy, timeline, live)
	response.Timeline = timeline.finish()
	return response
}

func exchange(ctx context.Context, r Request, policy Policy, timeline *recorder, live *liveBody) Response {
	if IsRawMethod(r.Method) {
		return sendRaw(ctx, r, policy)
	}
	ctx, cancel := policy.WithTimeout(ctx, r.Options)
	defer cancel()

	setup, err := newExchange(ctx, r, policy, timeline)
	if err != nil {
		return setupFailure(err)
	}
	if setup.simulation != nil {
		ctx = context.WithValue(ctx, simulationKey{}, setup.simulation)
	}
	setup.live = live
	response := setup.perform(ctx, policy.ResponseLimit())
	response.Unresolved = setup.unresolved
	response.Sent = setup.sent
	response.Request = setup.sentRequest
	response.Simulated = setup.simulation.report()
	response.Proxy = setup.proxy.Decision()
	return response
}

func (s *exchangeSetup) perform(ctx context.Context, limit int64) Response {
	incoming, err := s.client.Do(s.request)
	if err != nil {
		return classify(ctx, err)
	}
	defer incoming.Body.Close()
	if s.lean {
		return drain(ctx, incoming)
	}
	return collect(ctx, incoming, s.cookies, limit, s.live)
}

func drain(ctx context.Context, incoming *http.Response) Response {
	counted, err := io.Copy(io.Discard, incoming.Body)
	if err != nil {
		return classify(ctx, err)
	}
	return Response{Status: incoming.Status, StatusCode: incoming.StatusCode, Size: counted}
}

func setupFailure(err error) Response {
	kind := cmp.Or(KindOf(err), ErrorConfig)
	failure := withLocalized(Failure(kind, err.Error()), locales.Whole(err))
	failure.Unresolved = UnresolvedIn(err)
	return failure
}

func collect(ctx context.Context, incoming *http.Response, cookies *cookieLog, limit int64, live *liveBody) Response {
	cookies.record(incoming)
	if live != nil {
		live.open(opening(incoming, cookies))
	}
	body, received, err := readResponseBody(incoming, limit, live)
	truncated := int64(len(body)) > limit
	if truncated {
		body = body[:limit]
	}

	response := describe(incoming, cookies)
	response.Size = int64(len(body))
	response.Truncated = truncated
	response.ContentType = MediaType(incoming.Header.Get(HeaderContentType), body)
	response.setBody(body, incoming.Header.Get(HeaderContentType), truncated || err != nil)
	if err != nil {
		response.Failed = true
		response.Incomplete = incompleteBody(ctx, incoming, cookies.now, err, received)
	}
	return response
}

func readResponseBody(incoming *http.Response, limit int64, live *liveBody) ([]byte, int64, error) {
	counted := &countingReader{source: incoming.Body}
	decoded, err := DecodeBody(incoming.Header, counted)
	if err != nil {
		return nil, counted.count, err
	}
	defer decoded.Close()
	source := io.LimitReader(live.wrap(decoded), limit+1)
	if incoming.Body == http.NoBody || incoming.ContentLength <= 0 {
		body, err := io.ReadAll(source)
		return body, counted.count, err
	}
	var buffer bytes.Buffer
	buffer.Grow(int(min(incoming.ContentLength, limit)) + bytes.MinRead)
	_, err = buffer.ReadFrom(source)
	return buffer.Bytes(), counted.count, err
}

type exchangeSetup struct {
	request     *http.Request
	client      *http.Client
	cookies     *cookieLog
	unresolved  []string
	sent        *SentBody
	sentRequest *SentRequest
	simulation  *simulation
	proxy       *ProxyUse
	lean        bool
	live        *liveBody
}

func newExchange(ctx context.Context, r Request, policy Policy, timeline *recorder) (*exchangeSetup, error) {
	if len(r.Body) > maxEncodedBody {
		return nil, errBodyTooLarge
	}
	layers := r.Inherited
	r, err := Resolve(r)
	if err != nil {
		return nil, err
	}
	use, err := policy.ProxyUseFor(r.Options, layers, r.Variables)
	if err != nil {
		return nil, err
	}
	if r, err = withAWSProfile(ctx, r, policy); err != nil {
		return nil, err
	}
	if err := policy.checkKerberos(r); err != nil {
		return nil, err
	}
	profile, err := ProfileFor(r.Options.Conditions, nil)
	if err != nil {
		return nil, err
	}
	current := newSimulation(profile)
	prepared, err := prepare(r, policy.fileReader(), policy.fileOpener())
	if err != nil {
		return nil, err
	}
	prepared.releaseWith(ctx)
	if len(prepared.body) > maxRequestBody {
		return nil, errBodyTooLarge
	}

	outgoing, err := http.NewRequestWithContext(ctx, prepared.Method, prepared.URL, bytes.NewReader(prepared.body))
	if err != nil {
		return nil, err
	}
	prepared.streamTo(outgoing)
	for _, header := range prepared.Headers {
		outgoing.Header.Add(header.Key, header.Value)
	}
	withDefaultUserAgent(outgoing.Header)
	if host := outgoing.Header.Get("Host"); host != "" {
		outgoing.Host = host
	}

	cookies := &cookieLog{now: time.Now()}
	client := &http.Client{
		Jar:           newJar(sentCookies(r), cookies.now),
		Transport:     authRoute(r, outgoing.URL, policy, timeline.wrap(policy.simulatedRoute(r.Options, profile, current, use))),
		CheckRedirect: redirectPolicy(r.Options.NoFollowRedirects, cookies.record, prepared.credential),
	}
	setup := &exchangeSetup{request: outgoing, client: client, cookies: cookies, unresolved: prepared.Unresolved, simulation: current, proxy: use, lean: timeline == nil}
	if timeline != nil {
		setup.sentRequest = sentRequestOf(prepared, outgoing, r)
	}
	if policy.RecordBody && timeline != nil {
		setup.sent = sentBody(prepared.body, outgoing.Header.Get(HeaderContentType))
	}
	return setup, nil
}

func sentBody(body []byte, contentType string) *SentBody {
	return sentBodyWithin(body, contentType, maxSentBody)
}

func sentBodyWithin(body []byte, contentType string, limit int) *SentBody {
	if len(body) == 0 {
		return nil
	}
	size := int64(len(body))
	truncated := len(body) > limit
	if truncated {
		body = body[:limit]
	}
	text, encoding := EncodeBody(body, truncated)
	return &SentBody{Body: text, BodyEncoding: encoding, ContentType: MediaType(contentType, body), Size: size, Truncated: truncated}
}

func RedirectPolicy(noFollow bool, observe func(*http.Response)) func(next *http.Request, via []*http.Request) error {
	return redirectPolicy(noFollow, observe, "")
}

func redirectPolicy(noFollow bool, observe func(*http.Response), credential string) func(next *http.Request, via []*http.Request) error {
	return func(next *http.Request, via []*http.Request) error {
		if noFollow {
			return http.ErrUseLastResponse
		}
		if len(via) >= maxRedirects {
			return locales.Errorf(locales.EngineRequestRedirects, locales.Params{"count": maxRedirects})
		}
		if originOf(next.URL) != originOf(via[0].URL) {
			dropCredentials(next.Header, credential)
		}
		if observe != nil {
			observe(next.Response)
		}
		return nil
	}
}

func dropCredentials(header http.Header, credential string) {
	if credential != "" {
		header.Del(credential)
	}
	for name := range header {
		if redact.IsSecretHeader(name, false) {
			header.Del(name)
		}
	}
}

func opening(incoming *http.Response, cookies *cookieLog) Response {
	response := describe(incoming, cookies)
	response.ContentType = MediaType(incoming.Header.Get(HeaderContentType), nil)
	response.BodyEncoding = EncodingUTF8
	return response
}

func describe(incoming *http.Response, cookies *cookieLog) Response {
	return Response{
		Status:     incoming.Status,
		StatusCode: incoming.StatusCode,
		Headers:    FlattenHeaders(incoming.Header),
		Cookies:    cookies.entries,
		URL:        incoming.Request.URL.String(),
	}
}

func (p Policy) ResponseLimit() int64 {
	if p.MaxResponseBytes > 0 {
		return p.MaxResponseBytes
	}
	return defaultMaxResponse
}

const FailureStatus = "Error"

func Failure(kind, message string) Response {
	return Response{Status: FailureStatus, Error: kind, Body: message, BodyEncoding: EncodingUTF8}
}

func Failed(kind string, said locales.Message) Response {
	failure := Failure(kind, said.String())
	failure.Localized = &said
	return failure
}

func withLocalized(response Response, said *locales.Message) Response {
	response.Localized = said
	return response
}

func classify(ctx context.Context, err error) Response {
	var negotiated negotiateFailure
	var simulated *simulatedError
	switch {
	case errors.Is(err, errBlockedAddress), errors.Is(err, errHostNotPermitted):
		return withLocalized(Failure(ErrorBlocked, err.Error()), locales.Find(err))
	case errors.Is(ctx.Err(), context.DeadlineExceeded) && simulationFrom(ctx) != nil:
		return Failed(ErrorTimeout, locales.New(locales.EngineConditionsTimeout, locales.Params{"timeout": TimeoutMessage(ctx)}))
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		return Failed(ErrorTimeout, TimeoutMessage(ctx))
	case errors.Is(ctx.Err(), context.Canceled):
		return Failed(ErrorCancelled, locales.New(locales.EngineFailureCancelled, nil))
	case errors.As(err, &negotiated), errors.Is(err, errDatagramProxied):
		return withLocalized(Failure(ErrorConfig, err.Error()), locales.Find(err))
	case errors.As(err, &simulated):
		return Failed(ErrorNetwork, simulated.message())
	default:
		return networkFailure(err)
	}
}

func FlattenHeaders(header http.Header) []HeaderEntry {
	var entries []HeaderEntry
	for key, values := range header {
		for _, value := range values {
			entries = append(entries, HeaderEntry{Key: key, Value: value})
		}
	}
	return entries
}

func MediaType(contentType string, body []byte) string {
	if parsed, _, err := mime.ParseMediaType(contentType); err == nil {
		return parsed
	}
	if len(body) == 0 {
		return ""
	}
	parsed, _, _ := mime.ParseMediaType(http.DetectContentType(body))
	return parsed
}

func EncodeBody(body []byte, truncated bool) (string, string) {
	if truncated {
		body = trimPartialRune(body)
	}
	if isText(body) {
		return string(body), EncodingUTF8
	}
	return encodeBase64(body), EncodingBase64
}

func isText(body []byte) bool {
	return bytes.IndexByte(body, 0) < 0 && utf8.Valid(body)
}

func encodeBase64(body []byte) string {
	var encoded strings.Builder
	encoded.Grow(base64.StdEncoding.EncodedLen(len(body)))
	encoder := base64.NewEncoder(base64.StdEncoding, &encoded)
	encoder.Write(body)
	encoder.Close()
	return encoded.String()
}

func trimPartialRune(body []byte) []byte {
	for cut := 0; cut < utf8.UTFMax && cut < len(body); cut++ {
		if utf8.Valid(body[:len(body)-cut]) {
			return body[:len(body)-cut]
		}
	}
	return body
}
