package importer

import (
	"slices"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type shape int

const (
	shapeNone shape = iota
	shapeJSON
	shapeXML
	shapePairs
)

const (
	mediaXML   = "xml"
	mediaPairs = "x-www-form-urlencoded"
	wordJoiner = "_-"
	pairBreaks = "\"{}()<>"
)

var shapeOrder = []shape{shapeJSON, shapeXML, shapePairs}

func shapeOfMedia(mediaType string) shape {
	lowered := strings.ToLower(mediaType)
	switch {
	case engine.IsJSONType(lowered):
		return shapeJSON
	case strings.Contains(lowered, mediaXML):
		return shapeXML
	case strings.Contains(lowered, mediaPairs):
		return shapePairs
	}
	return shapeNone
}

func shapeOfBodyType(bodyType string) shape {
	switch bodyType {
	case engine.BodyJSON:
		return shapeJSON
	case engine.BodyXML, engine.BodySOAP:
		return shapeXML
	}
	return shapeNone
}

func (r *redactor) shaped(source string, candidate shape) (string, bool) {
	switch candidate {
	case shapeJSON:
		return r.json(source)
	case shapeXML:
		return r.xml(source)
	case shapePairs:
		return r.encodedPairs(source)
	}
	return source, false
}

func (r *redactor) document(source string, preferred shape) (string, bool) {
	partial := source
	for _, candidate := range append([]shape{preferred}, slices.DeleteFunc(slices.Clone(shapeOrder), func(other shape) bool { return other == preferred })...) {
		redacted, ok := r.shaped(source, candidate)
		if ok {
			return redacted, true
		}
		if partial == source {
			partial = redacted
		}
	}
	return partial, false
}

func (r *redactor) encodedPairs(source string) (string, bool) {
	core := strings.TrimSpace(source)
	if core == "" || strings.ContainsFunc(core, unicode.IsSpace) {
		return source, false
	}
	for _, pair := range strings.Split(core, pairJoin) {
		if name, _, assigned := strings.Cut(pair, pairAssign); !assigned || name == "" || strings.ContainsAny(name, pairBreaks) {
			return source, false
		}
	}
	return strings.Replace(source, core, r.pairs(core), 1), true
}

func isWordBreak(symbol rune) bool {
	return !unicode.IsLetter(symbol) && !unicode.IsDigit(symbol) && !strings.ContainsRune(wordJoiner, symbol)
}

func mentionsCredential(text string) bool {
	written := mapPlaceholders(text, func(string) string { return " " })
	return redact.LooksLikeCredential(written) || slices.ContainsFunc(strings.FieldsFunc(written, isWordBreak), redact.IsSensitiveName)
}

func (r *redactor) flagUnchecked(source string) {
	if mentionsCredential(source) {
		r.unchecked = appendUnique(r.unchecked, r.owner)
	}
}

func (r *redactor) text(source string, preferred shape) string {
	if strings.TrimSpace(source) == "" {
		return source
	}
	redacted, ok := r.document(source, preferred)
	if !ok {
		r.flagUnchecked(redacted)
	}
	return redacted
}

func (r *redactor) graphqlText(source string) string {
	redacted, ok := r.graphql(source)
	if !ok {
		r.flagUnchecked(redacted)
	}
	return redacted
}

func (r *redactor) graphqlBody(source string) string {
	for _, candidate := range []shape{shapeJSON, shapeXML} {
		if redacted, ok := r.shaped(source, candidate); ok {
			return redacted
		}
	}
	return r.graphqlText(source)
}

func (r *redactor) body(request workspace.Request) workspace.Request {
	if request.Method == methodGraphQL {
		request.GraphqlQuery = r.graphqlText(request.GraphqlQuery)
		request.Body = r.graphqlBody(request.Body)
		return request
	}
	resolved := engine.ResolvedBodyType(engine.Request{Headers: request.Headers, Body: request.Body, BodyType: request.BodyType})
	switch resolved {
	case engine.BodyForm, engine.BodyMultipart:
		request.Body = r.rows(request.Body, redact.IsSensitiveName)
	case engine.BodyNone, engine.BodyBinary, engine.BodyHex:
	default:
		request.Body = r.text(request.Body, shapeOfBodyType(resolved))
	}
	return request
}
