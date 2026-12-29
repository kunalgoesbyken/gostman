package engine

import (
	"bytes"
	"encoding/base64"
	"mime"
	"unicode/utf8"

	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/htmlindex"
	"golang.org/x/text/encoding/unicode"
	"golang.org/x/text/transform"
)

const (
	charsetParameter  = "charset"
	charsetMaxTrim    = 3
	charsetMaxDecoded = 4 << 20
)

func (r Response) BodyBytes() ([]byte, error) {
	switch {
	case r.Original != "":
		return base64.StdEncoding.DecodeString(r.Original)
	case r.BodyEncoding == EncodingBase64:
		return base64.StdEncoding.DecodeString(r.Body)
	}
	return []byte(r.Body), nil
}

func (r Response) Undecoded() Response {
	if r.Original != "" {
		r.Body, r.BodyEncoding = r.Original, EncodingBase64
		r.Original, r.Charset = "", ""
	}
	return r
}

func (r *Response) setBody(body []byte, contentType string, partial bool) {
	r.Body, r.BodyEncoding = EncodeBody(body, partial)
	if r.BodyEncoding != EncodingBase64 || len(body) > charsetMaxDecoded {
		return
	}
	if text, charset, ok := decodeCharset(body, contentType, partial); ok {
		r.Original, r.Charset = r.Body, charset
		r.Body, r.BodyEncoding = text, EncodingUTF8
	}
}

func decodeCharset(body []byte, contentType string, partial bool) (string, string, bool) {
	_, parameters, err := mime.ParseMediaType(contentType)
	label := parameters[charsetParameter]
	if err != nil || label == "" || isMediaType(MediaType(contentType, nil)) {
		return "", "", false
	}
	declared, err := htmlindex.Get(label)
	if err != nil {
		return "", "", false
	}
	name, err := htmlindex.Name(declared)
	if err != nil {
		return "", "", false
	}
	trimmable := 0
	if partial {
		trimmable = min(charsetMaxTrim, len(body))
	}
	for trim := 0; trim <= trimmable; trim++ {
		if text, ok := decodeText(declared, body[:len(body)-trim]); ok {
			return text, name, true
		}
	}
	return "", "", false
}

func decodeText(declared encoding.Encoding, body []byte) (string, bool) {
	decoded, _, err := transform.Bytes(unicode.BOMOverride(declared.NewDecoder()), body)
	if err != nil || !isText(decoded) || bytes.ContainsRune(decoded, utf8.RuneError) {
		return "", false
	}
	return string(decoded), true
}
