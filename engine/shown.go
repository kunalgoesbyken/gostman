package engine

import (
	"encoding/json"
	"strings"

	"github.com/kunalgoesbyken/gostman/datafile"
)

const (
	jsonSniffLimit = 500_000
	jsonSpace      = " \t\r\n"
)

var mediaTypePrefixes = []string{"image/", "audio/", "video/", "application/pdf"}

func IsJSONType(mediaType string) bool {
	return strings.Contains(strings.ToLower(mediaType), "json")
}

func TrimBOM(text string) string {
	return strings.TrimPrefix(text, datafile.ByteOrderMark)
}

func isJSONDocument(body string) bool {
	document := strings.Trim(TrimBOM(body), jsonSpace)
	if len(document) == 0 || len(document) > jsonSniffLimit || (document[0] != '{' && document[0] != '[') {
		return false
	}
	return json.Valid([]byte(document))
}

func (r Response) ShownType() string {
	if r.Error != "" || r.BodyEncoding == EncodingBase64 || IsJSONType(r.ContentType) || isMediaType(r.ContentType) {
		return r.ContentType
	}
	if isJSONDocument(r.Body) {
		return ContentTypeJSON
	}
	return r.ContentType
}

func isMediaType(mediaType string) bool {
	for _, prefix := range mediaTypePrefixes {
		if strings.HasPrefix(mediaType, prefix) {
			return true
		}
	}
	return false
}
