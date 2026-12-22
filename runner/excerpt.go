package runner

import (
	"bytes"
	"encoding/json"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
)

const excerptRunes = 200

func excerptOf(response engine.Response) string {
	if strings.TrimSpace(response.Body) == "" || response.BodyEncoding == engine.EncodingBase64 {
		return ""
	}
	flat := strings.Join(strings.Fields(maskedBody(response.Body)), " ")
	if runes := []rune(flat); len(runes) > excerptRunes {
		return string(runes[:excerptRunes]) + "…"
	}
	return flat
}

func maskedBody(body string) string {
	decoder := json.NewDecoder(strings.NewReader(body))
	decoder.UseNumber()
	var document any
	if decoder.Decode(&document) != nil || decoder.More() {
		return body
	}
	if !redact.MapSensitive(document, func(string, string) string { return redact.Masked }) {
		return body
	}
	var masked bytes.Buffer
	encoder := json.NewEncoder(&masked)
	encoder.SetEscapeHTML(false)
	if encoder.Encode(document) != nil {
		return body
	}
	return masked.String()
}
