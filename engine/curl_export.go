package engine

import (
	"cmp"
	"net/http"
	"strings"
)

const (
	curlJoin          = " \\\n  "
	curlMultipartType = "multipart/"
	curlFallbackFile  = "file.bin"
)

func (r Request) Curl() (string, error) {
	prepared, err := Prepare(r)
	if err != nil {
		return "", err
	}
	return prepared.curl(), nil
}

func (p Prepared) curl() string {
	head := "curl -g"
	switch method := p.explicitMethod(); method {
	case "":
	case http.MethodHead:
		head += " -I"
	default:
		head += " -X " + curlQuote(method)
	}
	lines := []string{head + " " + curlQuote(p.URL)}
	for _, header := range p.Headers {
		if !p.replacesHeader(header) {
			lines = append(lines, "-H "+curlQuote(curlHeaderText(header)))
		}
	}
	return strings.Join(append(lines, p.curlBody()...), curlJoin) + "\n"
}

func (p Prepared) hasBody() bool {
	return p.Body != "" || p.File != "" || len(p.Parts) > 0
}

func (p Prepared) explicitMethod() string {
	switch {
	case p.Method == http.MethodGet && !p.hasBody():
		return ""
	case p.Method == http.MethodPost && p.hasBody():
		return ""
	}
	return p.Method
}

func (p Prepared) replacesHeader(header HeaderEntry) bool {
	return len(p.Parts) > 0 && strings.EqualFold(header.Key, headerContentType) && strings.HasPrefix(strings.ToLower(header.Value), curlMultipartType)
}

func (p Prepared) curlBody() []string {
	switch {
	case len(p.Parts) > 0:
		return curlParts(p.Parts)
	case p.File != "":
		return []string{"--data-binary " + curlQuote("@"+p.File)}
	case p.Body != "":
		return []string{"--data-raw " + curlQuote(p.Body)}
	}
	return nil
}

func curlParts(parts []PreparedPart) []string {
	lines := make([]string, len(parts))
	for i, part := range parts {
		lines[i] = curlPart(part)
	}
	return lines
}

func curlPart(part PreparedPart) string {
	if part.File == nil {
		return "--form-string " + curlQuote(part.Name+"="+part.Value)
	}
	field := part.Name + "=@" + cmp.Or(*part.File, curlFallbackFile)
	if part.ContentType != "" {
		field += ";type=" + part.ContentType
	}
	return "-F " + curlQuote(field)
}

func curlHeaderText(header HeaderEntry) string {
	if header.Value == "" {
		return header.Key + ";"
	}
	return header.Key + ": " + header.Value
}

func curlQuote(text string) string {
	return "'" + strings.ReplaceAll(text, "'", `'\''`) + "'"
}
