package capture

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/har"
	"github.com/kunalgoesbyken/gostman/redact"
)

const (
	harCreator = "Gostman"
	harNoSize  = -1

	headerCookie    = "Cookie"
	headerSetCookie = "Set-Cookie"
)

type harCreatorInfo struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

type harLog struct {
	Version string         `json:"version"`
	Creator harCreatorInfo `json:"creator"`
	Entries []har.Entry    `json:"entries"`
}

func harPairs(headers []engine.HeaderEntry) []har.Pair {
	pairs := make([]har.Pair, 0, len(headers))
	for _, header := range headers {
		value := header.Value
		if isSecretHeader(header) {
			value = redact.Masked
		}
		pairs = append(pairs, har.Pair{Name: header.Key, Value: value})
	}
	return pairs
}

func harQuery(address string) []har.Pair {
	pairs := []har.Pair{}
	parsed, err := url.Parse(address)
	if err != nil {
		return pairs
	}
	for _, field := range strings.Split(parsed.RawQuery, fieldDivider) {
		if field == "" {
			continue
		}
		name, value, _ := strings.Cut(field, valueDivider)
		pairs = append(pairs, har.Pair{Name: unescaped(name), Value: unescaped(value)})
	}
	return pairs
}

func harCookies(headers []engine.HeaderEntry, name string, parse func(string) ([]*http.Cookie, error)) []har.Pair {
	pairs := []har.Pair{}
	for _, header := range headers {
		if !strings.EqualFold(header.Key, name) {
			continue
		}
		cookies, err := parse(header.Value)
		if err != nil {
			continue
		}
		for _, cookie := range cookies {
			pairs = append(pairs, har.Pair{Name: cookie.Name, Value: redact.Masked})
		}
	}
	return pairs
}

func parseSetCookie(line string) ([]*http.Cookie, error) {
	cookie, err := http.ParseSetCookie(line)
	if err != nil {
		return nil, err
	}
	return []*http.Cookie{cookie}, nil
}

func harRedirect(headers []engine.HeaderEntry) string {
	for _, header := range headers {
		if strings.EqualFold(header.Key, headerLocation) {
			return header.Value
		}
	}
	return ""
}

func (e Exchange) harRequest() har.Request {
	address := redact.MaskURL(e.URL)
	request := har.Request{
		Method:      e.Method,
		URL:         address,
		HTTPVersion: har.HTTPVersion,
		Cookies:     harCookies(e.Request.Headers, headerCookie, http.ParseCookie),
		Headers:     harPairs(e.Request.Headers),
		QueryString: harQuery(address),
		HeadersSize: harNoSize,
		BodySize:    e.Request.Size,
	}
	if e.Request.Body != "" && e.Request.BodyEncoding != engine.EncodingBase64 {
		request.PostData = &har.Post{MimeType: e.Request.ContentType, Text: e.Request.Body}
	}
	return request
}

func (e Exchange) harResponse() har.Response {
	content := har.Content{Size: e.Response.Size, MimeType: e.Response.ContentType, Text: &e.Response.Body}
	if e.Response.BodyEncoding == engine.EncodingBase64 {
		content.Encoding = engine.EncodingBase64
	}
	return har.Response{
		Status:      e.Status,
		StatusText:  http.StatusText(e.Status),
		HTTPVersion: har.HTTPVersion,
		Cookies:     harCookies(e.Response.Headers, headerSetCookie, parseSetCookie),
		Headers:     harPairs(e.Response.Headers),
		Content:     content,
		RedirectURL: harRedirect(e.Response.Headers),
		HeadersSize: harNoSize,
		BodySize:    e.Response.Size,
	}
}

func (e Exchange) harEntry() har.Entry {
	entry := har.Entry{
		StartedDateTime: e.Time.UTC().Format(time.RFC3339Nano),
		Time:            e.DurationMs,
		Request:         e.harRequest(),
		Response:        e.harResponse(),
		Timings:         har.Timings{Wait: e.DurationMs},
		Comment:         e.harComment(),
	}
	return entry
}

func (e Exchange) harComment() string {
	var notes []string
	if len(e.Rules) > 0 {
		notes = append(notes, "rules: "+strings.Join(e.Rules, ", "))
	}
	if e.Error != "" {
		notes = append(notes, e.Error)
	}
	return strings.Join(notes, "; ")
}

func HAR(exchanges []Exchange, version string) ([]byte, error) {
	entries := make([]har.Entry, 0, len(exchanges))
	for _, exchange := range exchanges {
		if exchange.URL == "" {
			continue
		}
		entries = append(entries, exchange.harEntry())
	}
	return json.MarshalIndent(map[string]harLog{"log": {
		Version: har.Version,
		Creator: harCreatorInfo{Name: harCreator, Version: version},
		Entries: entries,
	}}, "", "  ")
}
