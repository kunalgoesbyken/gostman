package main

import (
	"errors"
	"log"
	"net/http"
	"os"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/webapi"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8787"
	}

	mux := http.NewServeMux()
	mux.Handle(webapi.ProxyPath, loopbackOnly(webapi.NewHandler(engine.Policy{RecordBody: true, ProxyOverrides: true})))

	addr := "127.0.0.1:" + port
	srv := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: loopback.ReadHeaderTimeout,
	}

	log.Printf("Starting local proxy server on http://%s%s", addr, webapi.ProxyPath)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("Server failed: %v", err)
	}
}

func loopbackOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if forwarded := r.Header.Get("X-Forwarded-Host"); !loopback.IsHost(r.Host) || (forwarded != "" && !loopback.IsHost(forwarded)) {
			http.Error(w, "the local proxy only answers requests addressed to localhost", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}
