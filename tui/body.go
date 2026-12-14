package tui

import (
	"encoding/base64"
	"mime"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	fileStemLimit   = 80
	defaultFileStem = "response"
	binaryExtension = "bin"
	plainExtension  = "txt"
)

var reservedFileStems = map[string]bool{
	"con": true, "prn": true, "aux": true, "nul": true,
	"com1": true, "com2": true, "com3": true, "com4": true, "com5": true, "com6": true, "com7": true, "com8": true, "com9": true,
	"lpt1": true, "lpt2": true, "lpt3": true, "lpt4": true, "lpt5": true, "lpt6": true, "lpt7": true, "lpt8": true, "lpt9": true,
}

var mediaExtensions = []struct{ marker, extension string }{
	{"json", "json"},
	{"xml", "xml"},
	{"html", "html"},
}

type rawBody struct {
	name        string
	contentType string
	text        string
	binary      bool
}

func newRawBody(outcome runner.Outcome) rawBody {
	response := outcome.Response
	return rawBody{
		name:        outcome.Result.Name,
		contentType: response.ShownType(),
		text:        response.Body,
		binary:      response.BodyEncoding == engine.EncodingBase64,
	}
}

func (b rawBody) data() ([]byte, error) {
	if b.binary {
		return base64.StdEncoding.DecodeString(b.text)
	}
	return []byte(b.text), nil
}

func (b rawBody) jsonText() string {
	if b.binary {
		return ""
	}
	return engine.TrimBOM(b.text)
}

func (b rawBody) extension() string {
	if b.binary {
		return binaryExtension
	}
	media, _, err := mime.ParseMediaType(b.contentType)
	if err != nil {
		return plainExtension
	}
	for _, known := range mediaExtensions {
		if strings.Contains(media, known.marker) {
			return known.extension
		}
	}
	return plainExtension
}

func (b rawBody) fileStem() string {
	var stem strings.Builder
	dashed := false
	for _, r := range strings.ToLower(b.name) {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_':
			stem.WriteRune(r)
			dashed = false
		case !dashed && stem.Len() > 0:
			stem.WriteByte('-')
			dashed = true
		}
	}
	name := strings.Trim(string(truncatedRunes(stem.String(), fileStemLimit)), "-")
	switch {
	case name == "":
		return defaultFileStem
	case reservedFileStems[name]:
		return name + "-" + defaultFileStem
	}
	return name
}

func truncatedRunes(text string, limit int) []rune {
	runes := []rune(text)
	return runes[:min(len(runes), limit)]
}
