package engine

import (
	"cmp"
	"fmt"
	"net/http"
	"regexp"
	"strings"
)

const (
	curlJoin           = " \\\n  "
	curlMultipartType  = "multipart/"
	curlFallbackFile   = "file.bin"
	curlGlobCharacters = "[]{}"
	curlFileSyntax     = `";,\`
	curlSuppressedType = HeaderContentType + ":"
)

var (
	curlBareWord   = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)
	curlWebAddress = regexp.MustCompile(`(?i)^https?://`)
)

var curlProxyAuth = map[string]string{ProxyAuthNegotiate: "--proxy-negotiate --proxy-user :", ProxyAuthNTLM: "--proxy-ntlm"}

type CurlSpec struct {
	Method            string
	URL               string
	Headers           []HeaderEntry
	Body              string
	File              string
	Parts             []PreparedPart
	Fields            []HeaderEntry
	HTTPVersion       HTTPVersion
	Proxy             *PreparedProxy
	Negotiate         bool
	NoFollowRedirects bool
	InsecureTLS       bool
	MaxTimeSeconds    *int
	Globoff           bool
	Extra             []string
	Quote             func(string) string
}

func CurlGlobs(address string) bool {
	return strings.ContainsAny(address, curlGlobCharacters)
}

func CurlMaxTime(options Options) (int, bool) {
	switch {
	case options.TimeoutMs == NoTimeoutMs:
		return 0, true
	case options.TimeoutMs > 0:
		return (options.TimeoutMs + 999) / 1000, true
	}
	return 0, false
}

func (r Request) Curl() (string, error) {
	prepared, err := Prepare(r)
	if err != nil {
		return "", err
	}
	return prepared.CurlSpec(r.Options).Command(), nil
}

func (p Prepared) CurlSpec(options Options) CurlSpec {
	spec := CurlSpec{
		Method:            p.Method,
		URL:               p.URL,
		Headers:           p.Headers,
		Body:              p.Body,
		File:              p.File,
		Parts:             p.Parts,
		HTTPVersion:       HTTPVersion(p.HTTPVersion),
		Proxy:             p.Proxy,
		Negotiate:         p.Negotiate,
		NoFollowRedirects: options.NoFollowRedirects,
		InsecureTLS:       options.InsecureTLS,
		Globoff:           CurlGlobs(p.URL),
	}
	if seconds, set := CurlMaxTime(options); set {
		spec.MaxTimeSeconds = &seconds
	}
	return spec
}

func (s CurlSpec) Command() string {
	return strings.Join(s.Lines(), curlJoin)
}

func (s CurlSpec) Lines() []string {
	quote := s.Quote
	if quote == nil {
		quote = curlQuote
	}
	first := "curl" + s.methodFlag(quote)
	if !s.NoFollowRedirects {
		first += " -L"
	}
	if s.InsecureTLS {
		first += " -k"
	}
	if s.MaxTimeSeconds != nil {
		first += fmt.Sprintf(" --max-time %d", *s.MaxTimeSeconds)
	}
	if s.Globoff {
		first += " --globoff"
	}
	first += s.versionFlag()
	lines := []string{first + " " + s.urlArgument(quote)}
	lines = append(lines, s.proxyLines(quote)...)
	if s.Negotiate {
		lines = append(lines, "--negotiate -u :")
	}
	lines = append(lines, s.Extra...)
	for _, text := range s.headerTexts() {
		lines = append(lines, "-H "+quote(text))
	}
	return append(lines, s.bodyLines(quote)...)
}

func (s CurlSpec) sendsRaw() bool {
	return len(s.Parts) == 0 && len(s.Fields) == 0 && (s.Body != "" || s.File != "")
}

func (s CurlSpec) hasBody() bool {
	return s.Body != "" || s.File != "" || len(s.Parts) > 0 || len(s.Fields) > 0
}

func (s CurlSpec) methodFlag(quote func(string) string) string {
	switch {
	case s.Method == http.MethodGet && !s.hasBody(), s.Method == http.MethodPost && s.hasBody():
		return ""
	case s.Method == http.MethodHead && !s.hasBody():
		return " -I"
	}
	return " -X " + curlWordOf(s.Method, quote)
}

func (s CurlSpec) versionFlag() string {
	switch s.HTTPVersion {
	case HTTPVersion1:
		return " --http1.1"
	case HTTPVersion2:
		if strings.HasPrefix(s.URL, "http://") {
			return " --http2-prior-knowledge"
		}
		return " --http2"
	}
	return ""
}

func (s CurlSpec) urlArgument(quote func(string) string) string {
	if curlWebAddress.MatchString(s.URL) {
		return quote(s.URL)
	}
	return "--url " + quote(s.URL)
}

func (s CurlSpec) proxyLines(quote func(string) string) []string {
	switch {
	case s.Proxy == nil:
		return nil
	case s.Proxy.Mode == ProxyNone:
		return []string{"--noproxy " + quote(ProxyBypassAll)}
	}
	lines := []string{"-x " + quote(s.Proxy.Address)}
	if s.Proxy.Bypass != "" {
		lines = append(lines, "--noproxy "+quote(s.Proxy.Bypass))
	}
	if auth, found := curlProxyAuth[s.Proxy.Auth]; found {
		lines = append(lines, auth)
	}
	return lines
}

func (s CurlSpec) headerTexts() []string {
	texts := make([]string, 0, len(s.Headers)+1)
	named := false
	for _, header := range s.Headers {
		if s.replacesHeader(header) {
			continue
		}
		named = named || strings.EqualFold(header.Key, HeaderContentType)
		texts = append(texts, curlHeaderText(header))
	}
	if s.sendsRaw() && !named {
		texts = append(texts, curlSuppressedType)
	}
	return texts
}

func (s CurlSpec) replacesHeader(header HeaderEntry) bool {
	return len(s.Parts) > 0 && strings.EqualFold(header.Key, HeaderContentType) && strings.HasPrefix(strings.ToLower(header.Value), curlMultipartType)
}

func (s CurlSpec) bodyLines(quote func(string) string) []string {
	var lines []string
	for _, field := range s.Fields {
		lines = append(lines, "--data-urlencode "+quote(field.Key+"="+field.Value))
	}
	for _, part := range s.Parts {
		lines = append(lines, curlPart(part, quote))
	}
	switch {
	case !s.sendsRaw():
	case s.File != "":
		lines = append(lines, "--data-binary "+quote("@"+s.File))
	default:
		lines = append(lines, "--data-raw "+quote(s.Body))
	}
	return lines
}

func curlPart(part PreparedPart, quote func(string) string) string {
	if part.File == nil {
		return "--form-string " + quote(part.Name+"="+part.Value)
	}
	field := part.Name + "=@" + curlFileName(cmp.Or(*part.File, curlFallbackFile))
	if part.ContentType != "" {
		field += ";type=" + part.ContentType
	}
	return "-F " + quote(field)
}

func curlFileName(name string) string {
	if !strings.ContainsAny(name, curlFileSyntax) {
		return name
	}
	return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`).Replace(name) + `"`
}

func curlHeaderText(header HeaderEntry) string {
	if header.Value == "" {
		return header.Key + ";"
	}
	return header.Key + ": " + header.Value
}

func curlWordOf(text string, quote func(string) string) string {
	if curlBareWord.MatchString(text) {
		return text
	}
	return quote(text)
}

func curlQuote(text string) string {
	return "'" + strings.ReplaceAll(text, "'", `'\''`) + "'"
}
