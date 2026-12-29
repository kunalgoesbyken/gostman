package engine

import (
	"encoding/base64"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/loopback"
)

const (
	methodGraphQL = "GRAPHQL"

	AuthBasic  = "basic"
	AuthBearer = "bearer"
	AuthAPIKey = "apikey"
	authQuery  = "query"

	HeaderContentType   = "Content-Type"
	headerAuthorization = "Authorization"
)

func Prepare(r Request) (Prepared, error) {
	prepared, err := prepare(r, nil, nil)
	if err == nil && utf8.Valid(prepared.body) {
		prepared.Body = string(prepared.body)
	}
	return prepared, err
}

func prepare(r Request, files FileReader, open FileOpener) (Prepared, error) {
	stream := &bodyStream{open: open}
	layers := r.Inherited
	r, err := Resolve(r)
	if err != nil {
		return Prepared{}, err
	}
	expansion, err := newSubstitution(r.Variables)
	if err != nil {
		return Prepared{}, err
	}
	if files != nil {
		expansion.readingFiles(files)
	}
	prepared, err := prepareWith(r, expansion, stream)
	if err != nil {
		stream.close()
		return Prepared{}, withUnresolved(err, expansion.missing)
	}
	prepared.Unresolved = expansion.missing
	prepared.Proxy = preparedProxy(r.Options.Proxy, layers, expansion.apply)
	return prepared, nil
}

func prepareWith(r Request, expansion *substitution, stream *bodyStream) (Prepared, error) {
	substitute := expansion.apply

	method := strings.ToUpper(strings.TrimSpace(r.Method))
	isGraphQL := method == methodGraphQL
	if isGraphQL {
		method = http.MethodPost
	}
	if method == "" {
		method = http.MethodGet
	}

	target, err := buildURL(r, expansion)
	if err != nil {
		return Prepared{}, err
	}

	headers, err := parsePairs(r.Headers)
	if err != nil {
		return Prepared{}, locales.Wrap(locales.EngineRequestHeadersInvalid, nil, err)
	}
	headers = substitutePairs(headers, substitute)

	built, err := buildBody(r, isGraphQL, substitute, stream)
	if err != nil {
		return Prepared{}, err
	}
	body, contentType := built.data, built.contentType
	streamed := stream.streamed()
	if streamed && signsBody(r.Auth) {
		streamed = false
		if body, err = stream.load(); err != nil {
			return Prepared{}, err
		}
		stream.close()
	}
	if r.BodyType == BodySOAP && len(body) > 0 {
		headers, contentType = soapHeaders(headers, body)
	}
	if contentType != "" && !hasHeader(headers, HeaderContentType) {
		headers = append(headers, pair{HeaderContentType, contentType})
	}
	headers, err = applyAuth(r.Auth, substitute, headers, target)
	if err != nil {
		return Prepared{}, err
	}
	if body, err = applyBodyAuth(r.Auth, substitute, body); err != nil {
		return Prepared{}, err
	}
	if headers, body, err = signRequest(r.Auth, substitute, method, target, headers, body); err != nil {
		return Prepared{}, err
	}
	if err := expansion.failure(); err != nil {
		return Prepared{}, err
	}

	prepared := Prepared{Method: method, URL: target.String(), Parts: built.parts, File: built.file, HTTPVersion: string(r.Options.HTTPVersion), Negotiate: r.Auth.Type == AuthKerberos, body: body, credential: credentialHeader(r.Auth, substitute)}
	if streamed {
		prepared.stream = stream
	}
	for _, header := range headers {
		prepared.Headers = append(prepared.Headers, HeaderEntry{Key: header.key, Value: header.value})
	}
	return prepared, nil
}

func buildURL(r Request, expansion *substitution) (*url.URL, error) {
	substitute := expansion.apply
	raw := strings.TrimSpace(substitute(r.URL))
	if raw == "" {
		return nil, locales.Errorf(locales.EngineRequestUrlRequired, nil)
	}
	if !strings.Contains(raw, "://") {
		if typed, fixed, found := missingColon(raw); found {
			return nil, locales.Errorf(locales.EngineRequestUrlSchemeTypo, locales.Params{"typed": typed, "fixed": fixed})
		}
		raw = defaultScheme(raw) + "://" + raw
	}

	target, err := url.Parse(strings.ReplaceAll(raw, " ", "%20"))
	if err != nil || target.Host == "" {
		return nil, invalidURL(raw, expansion.missing)
	}
	if target.Scheme == schemeMQTT || target.Scheme == schemeMQTTS {
		return nil, locales.Errorf(locales.EngineRequestUrlSchemeMqtt, nil)
	}
	if target.Scheme != "http" && target.Scheme != "https" {
		return nil, locales.Errorf(locales.EngineRequestUrlScheme, locales.Params{"scheme": target.Scheme})
	}

	target.RawPath = escapePath(target.RawPath)
	target.RawQuery = escapeNonASCII(target.RawQuery)

	params, err := parsePairs(r.QueryParams)
	if err != nil {
		return nil, locales.Wrap(locales.EngineRequestQueryInvalid, nil, err)
	}
	overrideQuery(target, substitutePairs(params, substitute))
	return target, nil
}

func invalidURL(raw string, missing []string) error {
	switch {
	case len(missing) > 0:
		return locales.Errorf(locales.EngineRequestUrlInvalidMissing, locales.Params{"url": raw, "reason": notDefinedMessage(missing)})
	case hostHasSpace(raw):
		return locales.Errorf(locales.EngineRequestUrlInvalidSpace, locales.Params{"url": raw})
	}
	return locales.Errorf(locales.EngineRequestUrlInvalid, locales.Params{"url": raw})
}

const (
	schemeMQTT  = "mqtt"
	schemeMQTTS = "mqtts"
)

var (
	webSchemes       = []string{"http", "https"}
	schemeSeparators = []string{"//", ":/"}
)

func missingColon(raw string) (typed, fixed string, found bool) {
	lowered := strings.ToLower(raw)
	for _, scheme := range webSchemes {
		for _, separator := range schemeSeparators {
			prefix := scheme + separator
			if strings.HasPrefix(lowered, prefix) && len(raw) > len(prefix) {
				return raw[:len(prefix)], scheme + "://" + raw[len(prefix):], true
			}
		}
	}
	return "", "", false
}

func hostHasSpace(raw string) bool {
	_, authority, _ := strings.Cut(raw, "://")
	if end := strings.IndexAny(authority, "/?#"); end >= 0 {
		authority = authority[:end]
	}
	return strings.Contains(authority, " ")
}

func escapePath(raw string) string {
	var escaped strings.Builder
	for i := 0; i < len(raw); i++ {
		if isPathByte(raw[i]) {
			escaped.WriteByte(raw[i])
			continue
		}
		fmt.Fprintf(&escaped, "%%%02X", raw[i])
	}
	return escaped.String()
}

func isPathByte(b byte) bool {
	return b >= 'a' && b <= 'z' || b >= 'A' && b <= 'Z' || b >= '0' && b <= '9' || strings.IndexByte("-._~!$&'()*+,;=:@/[]%", b) >= 0
}

func escapeNonASCII(raw string) string {
	var escaped strings.Builder
	for i := 0; i < len(raw); i++ {
		if raw[i] < utf8.RuneSelf {
			escaped.WriteByte(raw[i])
			continue
		}
		fmt.Fprintf(&escaped, "%%%02X", raw[i])
	}
	return escaped.String()
}

func defaultScheme(raw string) string {
	host := raw
	if end := strings.IndexAny(host, "/?#"); end >= 0 {
		host = host[:end]
	}
	if name, _, err := net.SplitHostPort(host); err == nil {
		host = name
	}
	if loopback.IsName(host) || net.ParseIP(strings.Trim(host, "[]")) != nil {
		return "http"
	}
	return "https"
}

func overrideQuery(target *url.URL, params []pair) {
	if len(params) == 0 {
		return
	}
	var keys []string
	replacements := map[string][]string{}
	for _, param := range params {
		if _, seen := replacements[param.key]; !seen {
			keys = append(keys, param.key)
		}
		replacements[param.key] = append(replacements[param.key], url.QueryEscape(param.key)+"="+url.QueryEscape(param.value))
	}
	var segments []string
	placed := map[string]bool{}
	for _, segment := range querySegments(target.RawQuery) {
		key, _, _ := strings.Cut(segment, "=")
		key = unescapeQuery(key)
		switch {
		case replacements[key] == nil:
			segments = append(segments, segment)
		case !placed[key]:
			placed[key] = true
			segments = append(segments, replacements[key]...)
		}
	}
	for _, key := range keys {
		if !placed[key] {
			segments = append(segments, replacements[key]...)
		}
	}
	target.RawQuery = strings.Join(segments, "&")
}

func querySegments(raw string) []string {
	if raw == "" {
		return nil
	}
	return strings.Split(raw, "&")
}

func unescapeQuery(text string) string {
	if decoded, err := url.QueryUnescape(text); err == nil {
		return decoded
	}
	return text
}

func queryPairsOf(raw string) []pair {
	var pairs []pair
	for _, segment := range querySegments(raw) {
		if segment == "" {
			continue
		}
		key, value, _ := strings.Cut(segment, "=")
		pairs = append(pairs, pair{unescapeQuery(key), unescapeQuery(value)})
	}
	return pairs
}

func credentialHeader(auth Auth, substitute func(string) string) string {
	if auth.Type != AuthAPIKey || auth.In == authQuery {
		return ""
	}
	return strings.TrimSpace(substitute(auth.Key))
}

func applyAuth(auth Auth, substitute func(string) string, headers []pair, target *url.URL) ([]pair, error) {
	switch auth.Type {
	case AuthBasic:
		credentials := substitute(auth.Username) + ":" + substitute(auth.Password)
		encoded := base64.StdEncoding.EncodeToString([]byte(credentials))
		return setHeader(headers, headerAuthorization, "Basic "+encoded), nil
	case AuthBearer:
		return setHeader(headers, headerAuthorization, "Bearer "+substitute(auth.Token)), nil
	case AuthAPIKey:
		key, value := substitute(auth.Key), substitute(auth.Value)
		if strings.TrimSpace(key) == "" {
			return headers, nil
		}
		if auth.In == authQuery {
			overrideQuery(target, []pair{{key, value}})
			return headers, nil
		}
		return setHeader(headers, key, value), nil
	case AuthOAuth2:
		if value, ok := oauthHeader(auth.OAuth2); ok {
			return setHeader(headers, headerAuthorization, value), nil
		}
		return headers, nil
	case AuthJWT:
		return labelled(jwtLabel)(applyJWT(auth.JWT, substitute, headers, target))
	case AuthASAP:
		return labelled(asapLabel)(applyASAP(auth.ASAP, substitute, headers))
	default:
		return headers, nil
	}
}

func applyBodyAuth(auth Auth, substitute func(string) string, body []byte) ([]byte, error) {
	if auth.Type != AuthWSSecurity || len(body) == 0 {
		return body, nil
	}
	return applyWSSecurity(auth, substitute, body)
}

func hasHeader(headers []pair, name string) bool {
	for _, header := range headers {
		if strings.EqualFold(header.key, name) {
			return true
		}
	}
	return false
}

func setHeader(headers []pair, name, value string) []pair {
	kept := make([]pair, 0, len(headers)+1)
	for _, header := range headers {
		if !strings.EqualFold(header.key, name) {
			kept = append(kept, header)
		}
	}
	return append(kept, pair{name, value})
}
