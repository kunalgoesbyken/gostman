package main

import (
	"bytes"
	"encoding/base64"
	"mime"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	bodyRoute       = "/__body/"
	bodyInlineLimit = 1 << 20
	bodyStoreLimit  = 128 << 20
	bodyTTL         = 30 * time.Second

	bodyFallbackType = "application/octet-stream"
	bodySandbox      = "sandbox"
	fetchSiteHeader  = "Sec-Fetch-Site"
	fetchSameOrigin  = "same-origin"
)

type SentResponse struct {
	engine.Response
	BodyPath string `json:"bodyPath,omitempty"`
}

type storedBody struct {
	data        []byte
	contentType string
	expiry      *time.Timer
}

type bodyStore struct {
	mu      sync.Mutex
	entries map[string]*storedBody
	order   []string
	size    int
	ttl     time.Duration
	limit   int
}

func newBodyStore(ttl time.Duration, limit int) *bodyStore {
	return &bodyStore{entries: map[string]*storedBody{}, ttl: ttl, limit: limit}
}

func (s *bodyStore) detach(response engine.Response) SentResponse {
	if len(response.Body) <= bodyInlineLimit {
		return SentResponse{Response: response}
	}
	data, ok := bodyBytes(response)
	if !ok {
		return SentResponse{Response: response}
	}
	path, stored := s.put(response.ContentType, data)
	if !stored {
		return SentResponse{Response: response}
	}
	response.Body = ""
	return SentResponse{Response: response, BodyPath: path}
}

func bodyBytes(response engine.Response) ([]byte, bool) {
	if response.BodyEncoding != engine.EncodingBase64 {
		return []byte(response.Body), true
	}
	data, err := base64.StdEncoding.DecodeString(response.Body)
	return data, err == nil
}

func (s *bodyStore) put(contentType string, data []byte) (string, bool) {
	if len(data) > s.limit {
		return "", false
	}
	if _, _, err := mime.ParseMediaType(contentType); err != nil {
		contentType = bodyFallbackType
	}
	id := uuid.NewString()
	s.mu.Lock()
	defer s.mu.Unlock()
	for s.size+len(data) > s.limit {
		s.removeLocked(s.order[0])
	}
	entry := &storedBody{data: data, contentType: contentType}
	entry.expiry = time.AfterFunc(s.ttl, func() { s.remove(id) })
	s.entries[id] = entry
	s.order = append(s.order, id)
	s.size += len(data)
	return bodyRoute + id, true
}

func (s *bodyStore) remove(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.removeLocked(id)
}

func (s *bodyStore) removeLocked(id string) {
	entry, ok := s.entries[id]
	if !ok {
		return
	}
	entry.expiry.Stop()
	delete(s.entries, id)
	s.order = slices.DeleteFunc(s.order, func(other string) bool { return other == id })
	s.size -= len(entry.data)
}

func (s *bodyStore) lookup(id string) (*storedBody, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.entries[id]
	return entry, ok
}

func (s *bodyStore) clear() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id := range s.entries {
		s.removeLocked(id)
	}
}

func (s *bodyStore) serving(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, bodyRoute) {
			next.ServeHTTP(w, r)
			return
		}
		s.serve(w, r)
	})
}

func (s *bodyStore) serve(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if !fromOwnPage(r) {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	entry, ok := s.lookup(strings.TrimPrefix(r.URL.Path, bodyRoute))
	if !ok {
		http.NotFound(w, r)
		return
	}
	header := w.Header()
	header.Set("Content-Type", entry.contentType)
	header.Set("Content-Security-Policy", bodySandbox)
	header.Set("X-Content-Type-Options", "nosniff")
	header.Set("Cache-Control", "no-store")
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(entry.data))
}

func fromOwnPage(r *http.Request) bool {
	if site := r.Header.Get(fetchSiteHeader); site != "" && site != fetchSameOrigin {
		return false
	}
	origin := r.Header.Get("Origin")
	if origin == "" {
		return true
	}
	parsed, err := url.Parse(origin)
	return err == nil && parsed.Host == r.Host
}
