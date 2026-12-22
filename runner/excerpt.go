package runner

import (
	"bytes"
	"encoding/json"
	"encoding/xml"
	"errors"
	"io"
	"net/url"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
)

const (
	excerptRunes  = 200
	bodyLabel     = "response."
	markupStart   = "<"
	jsonStarts    = `{["`
	tokenBoundary = `"'<>&=,;`
)

func (s *session) excerptOf(request Request, response engine.Response) string {
	body := strings.TrimSpace(response.Body)
	if body == "" || response.BodyEncoding == engine.EncodingBase64 {
		return ""
	}
	guard := s.guard(request)
	switch {
	case strings.ContainsAny(body[:1], jsonStarts):
		body = maskedJSON(body)
	case strings.HasPrefix(body, markupStart):
		body = learnMarkup(guard, body)
	default:
		learnFields(guard, body)
	}
	return shortened(strings.Join(strings.Fields(guard.Text(body)), " "))
}

func shortened(text string) string {
	runes := []rune(text)
	if len(runes) <= excerptRunes {
		return text
	}
	kept := string(runes[:excerptRunes])
	end := strings.LastIndexFunc(kept, func(symbol rune) bool {
		return symbol > unicode.MaxASCII || unicode.IsSpace(symbol) || strings.ContainsRune(tokenBoundary, symbol)
	})
	if end < 0 {
		return ""
	}
	_, width := utf8.DecodeRuneInString(kept[end:])
	return strings.TrimSpace(kept[:end+width]) + "…"
}

func maskedJSON(body string) string {
	decoder := json.NewDecoder(strings.NewReader(body))
	decoder.UseNumber()
	var masked bytes.Buffer
	encoder := json.NewEncoder(&masked)
	encoder.SetEscapeHTML(false)
	changed := false
	for {
		var document any
		err := decoder.Decode(&document)
		if errors.Is(err, io.EOF) {
			if !changed {
				return body
			}
			return masked.String()
		}
		if err != nil {
			return ""
		}
		changed = maskNumbers(document) || changed
		changed = redact.MapSensitive(document, func(string, string) string { return redact.Masked }) || changed
		if encoder.Encode(document) != nil {
			return ""
		}
	}
}

func maskNumbers(node any) bool {
	changed := false
	switch value := node.(type) {
	case map[string]any:
		for name, member := range value {
			number, isNumber := member.(json.Number)
			if isNumber && isSecretField(name, number.String()) {
				value[name], changed = redact.Masked, true
				continue
			}
			changed = maskNumbers(member) || changed
		}
	case []any:
		for _, member := range value {
			changed = maskNumbers(member) || changed
		}
	}
	return changed
}

func isSecretField(name, value string) bool {
	return redact.MapSensitive(map[string]any{name: value}, func(_, shown string) string { return shown })
}

func learnField(guard *redact.Redactor, name, value string) {
	if value = strings.TrimSpace(value); isSecretField(name, value) {
		guard.LearnSecret(bodyLabel+name, value)
	}
}

func learnFields(guard *redact.Redactor, body string) {
	fields, _ := url.ParseQuery(body)
	for name, values := range fields {
		for _, value := range values {
			learnField(guard, name, value)
		}
	}
}

func learnMarkup(guard *redact.Redactor, body string) string {
	decoder := xml.NewDecoder(strings.NewReader(body))
	decoder.Strict = false
	decoder.AutoClose = xml.HTMLAutoClose
	decoder.Entity = xml.HTMLEntity
	decoder.CharsetReader = func(_ string, input io.Reader) (io.Reader, error) { return input, nil }
	element := ""
	for {
		read := decoder.InputOffset()
		token, err := decoder.RawToken()
		if errors.Is(err, io.EOF) {
			return body
		}
		if err != nil {
			return body[:read]
		}
		switch node := token.(type) {
		case xml.StartElement:
			element = node.Name.Local
			for _, attribute := range node.Attr {
				learnField(guard, attribute.Name.Local, attribute.Value)
			}
		case xml.EndElement:
			element = ""
		case xml.CharData:
			learnField(guard, element, string(node))
		}
	}
}
