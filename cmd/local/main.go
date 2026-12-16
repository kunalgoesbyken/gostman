package main

import (
	"errors"
	"log"
	"net/http"
	"os"
	"time"

	handler "github.com/kunalgoesbyken/gostman/api"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/loopback"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8787"
	}

	handler.Policy = engine.Policy{RecordBody: true, ProxyOverrides: true}

	mux := http.NewServeMux()
	mux.HandleFunc("/api/proxy", loopbackOnly(handler.Handler))

	addr := "127.0.0.1:" + port
	srv := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	log.Printf("Starting local proxy server on http://%s/api/proxy", addr)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("Server failed: %v", err)
	}
}

func loopbackOnly(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !isLoopbackHost(r.Host) || !isLoopbackHost(r.Header.Get("X-Forwarded-Host")) {
			http.Error(w, "the local proxy only answers requests addressed to localhost", http.StatusForbidden)
			return
		}
		next(w, r)
	}
}

func isLoopbackHost(hostport string) bool {
	return hostport == "" || loopback.IsHost(hostport)
}
