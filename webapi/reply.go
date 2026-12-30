package webapi

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
)

const (
	maxRequestBytes      = 14 << 20
	maxProxiedReplyBytes = 3 << 20
	maxReplyBytes        = 4_400_000
	maxOpenAPIBytes      = openapi.DefaultMaxBytes
	maxImportBytes       = 10 << 20
	maxImportReplyBytes  = 40 << 20
	gzipReplyFloor       = 1 << 20
	maxLinkBytes         = 4 << 20
	maxOpenAPIRefs       = 10
	base64Block          = 4
)

const replyTooLarge = "the response and its headers are too large for the hosted relay to return; use a local relay or the desktop app to get the full response"

func capped[R any](reply, tooLarge R) R {
	if encoded, err := encodeJSON(reply); err == nil && len(encoded) > maxReplyBytes {
		return tooLarge
	}
	return reply
}

func (s *server) writeImport(w http.ResponseWriter, r *http.Request) {
	reply := s.runImport(r)
	encoded, err := json.Marshal(reply)
	if err == nil && len(encoded) > maxImportReplyBytes {
		encoded, err = json.Marshal(importer.Reply{Error: "the result is too large for the web app"})
	}
	if err != nil {
		log.Printf("proxy: failed to encode import reply: %v", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", engine.ContentTypeJSON)
	if len(encoded) > gzipReplyFloor && acceptsGzip(r) {
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Add("Vary", "Accept-Encoding")
		compressor := gzip.NewWriter(w)
		if _, err := compressor.Write(append(encoded, '\n')); err != nil {
			log.Printf("proxy: failed to write response: %v", err)
		}
		if err := compressor.Close(); err != nil {
			log.Printf("proxy: failed to write response: %v", err)
		}
		return
	}
	if _, err := w.Write(append(encoded, '\n')); err != nil {
		log.Printf("proxy: failed to write response: %v", err)
	}
}

func limitRequestBody(w http.ResponseWriter, r *http.Request) bool {
	body := http.MaxBytesReader(w, r.Body, maxRequestBytes)
	switch strings.ToLower(strings.TrimSpace(r.Header.Get("Content-Encoding"))) {
	case "", "identity":
		r.Body = body
		return true
	case "gzip":
		unpacked, err := gzip.NewReader(body)
		if err != nil {
			http.Error(w, "the request body is not valid gzip", http.StatusBadRequest)
			return false
		}
		r.Body = struct {
			io.Reader
			io.Closer
		}{http.MaxBytesReader(w, io.NopCloser(unpacked), maxRequestBytes), body}
		r.Header.Del("Content-Encoding")
		return true
	default:
		http.Error(w, "unsupported content encoding", http.StatusUnsupportedMediaType)
		return false
	}
}

func acceptsGzip(r *http.Request) bool {
	for _, header := range r.Header.Values("Accept-Encoding") {
		for _, item := range strings.Split(header, ",") {
			name, parameters, _ := strings.Cut(item, ";")
			if !strings.EqualFold(strings.TrimSpace(name), "gzip") {
				continue
			}
			return strings.ReplaceAll(strings.ToLower(parameters), " ", "") != "q=0"
		}
	}
	return false
}

func encodeJSON(payload any) ([]byte, error) {
	var encoded bytes.Buffer
	encoder := json.NewEncoder(&encoded)
	encoder.SetEscapeHTML(false)
	err := encoder.Encode(payload)
	return encoded.Bytes(), err
}

func writeJSON(w http.ResponseWriter, payload any) {
	encoded, err := encodeJSON(payload)
	writeEncoded(w, encoded, err)
}

func writeEncoded(w http.ResponseWriter, encoded []byte, err error) {
	if err != nil {
		log.Printf("proxy: failed to encode response: %v", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", engine.ContentTypeJSON)
	if _, err := w.Write(encoded); err != nil {
		log.Printf("proxy: failed to write response: %v", err)
	}
}

func (s *server) writeReply(w http.ResponseWriter, response engine.Response) {
	encoded, err := encodeJSON(response)
	if err == nil && s.replyLimit > 0 && len(encoded) > s.replyLimit {
		encoded, err = fitReply(response, s.replyLimit)
	}
	writeEncoded(w, encoded, err)
}

func fitReply(response engine.Response, limit int) ([]byte, error) {
	response = response.Undecoded()
	for _, candidate := range []engine.Response{response, withoutEchoes(response)} {
		encoded, err := encodeJSON(candidate)
		if err != nil || len(encoded) <= limit {
			return encoded, err
		}
		if shorter, err := encodeJSON(withShorterBody(candidate, len(encoded)-limit)); err != nil || len(shorter) <= limit {
			return shorter, err
		}
	}
	return encodeJSON(engine.Failure(engine.ErrorInternal, replyTooLarge))
}

func withoutEchoes(response engine.Response) engine.Response {
	response.Timeline, response.Sent, response.Request = nil, nil, nil
	return response
}

func withShorterBody(response engine.Response, excess int) engine.Response {
	keep := max(0, len(response.Body)-excess)
	if response.BodyEncoding == engine.EncodingBase64 {
		keep -= keep % base64Block
	} else {
		for keep > 0 && !utf8.RuneStart(response.Body[keep]) {
			keep--
		}
	}
	response.Body, response.Truncated = response.Body[:keep], true
	if kept, err := response.BodyBytes(); err == nil {
		response.Size = int64(len(kept))
	}
	return response
}
