package webapi

import (
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/loopback"
)

var Hosted = sync.OnceValue(func() http.Handler {
	hostedServer := newServer(Policy, hostedAdmission(newLimiter(clientRequestsPerWindow, rateWindow)))
	hostedServer.replyLimit = maxReplyBytes
	return hostedServer
})

const (
	clientRequestsPerWindow = 120
	rateWindow              = time.Minute
	maxTrackedClients       = 10000
)

type limiter struct {
	mu        sync.Mutex
	limit     int
	window    time.Duration
	windowEnd time.Time
	counts    map[string]int
}

func newLimiter(limit int, window time.Duration) *limiter {
	return &limiter{limit: limit, window: window, counts: make(map[string]int)}
}

func (l *limiter) allow(key string) (time.Duration, bool) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if now.After(l.windowEnd) {
		clear(l.counts)
		l.windowEnd = now.Add(l.window)
	}
	wait := l.windowEnd.Sub(now)
	count, tracked := l.counts[key]
	if count >= l.limit {
		return wait, false
	}
	if !tracked && len(l.counts) >= maxTrackedClients {
		for evicted := range l.counts {
			delete(l.counts, evicted)
			break
		}
	}
	l.counts[key] = count + 1
	return wait, true
}

func hostedAdmission(l *limiter) func(http.ResponseWriter, *http.Request) bool {
	return func(w http.ResponseWriter, r *http.Request) bool {
		if isLocalPeer(r) {
			return true
		}
		if !isBrowser(r) {
			http.Error(w, "the hosted relay answers the web app in a browser only", http.StatusForbidden)
			return false
		}
		wait, allowed := l.allow(clientKey(r))
		if allowed {
			return true
		}
		w.Header().Set("Retry-After", strconv.Itoa(int((wait+time.Second-1)/time.Second)))
		http.Error(w, "too many requests, try again shortly", http.StatusTooManyRequests)
		return false
	}
}

func isBrowser(r *http.Request) bool {
	return r.Header.Get("Origin") != "" || r.Header.Get("Sec-Fetch-Site") != ""
}

func isLocalPeer(r *http.Request) bool {
	return r.Header.Get("X-Forwarded-For") == "" && loopback.IsHost(r.RemoteAddr)
}

func clientKey(r *http.Request) string {
	if forwarded, _, _ := strings.Cut(r.Header.Get("X-Forwarded-For"), ","); strings.TrimSpace(forwarded) != "" {
		return strings.TrimSpace(forwarded)
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}
