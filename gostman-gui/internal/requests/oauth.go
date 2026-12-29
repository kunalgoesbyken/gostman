package requests

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/loopback"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	authorizationTimeout = 5 * time.Minute
	authorizationKey     = "oauth-authorization"
	callbackPage         = `<!doctype html><meta charset="utf-8"><title>Gostman</title><body style="font-family:sans-serif;padding:2rem">%s You can close this tab and return to Gostman.</body>`
	fragmentPage         = `<!doctype html><meta charset="utf-8"><title>Gostman</title><body style="font-family:sans-serif;padding:2rem">Finishing the sign-in.<script>
const answer = location.hash.slice(1) || location.search.slice(1)
history.replaceState(null, "", location.pathname)
fetch(location.pathname, { method: "POST", body: answer })
  .then((reply) => reply.text())
  .then((text) => { document.body.textContent = text })
  .catch(() => { document.body.textContent = "The sign-in answer could not be sent to Gostman." })
</script></body>`
	maxFragmentBytes = 64 << 10
)

type AuthorizationResult struct {
	Code         string `json:"code"`
	CodeVerifier string `json:"codeVerifier"`
	RedirectURI  string `json:"redirectUri"`
	Issuer       string `json:"issuer"`
	AccessToken  string `json:"accessToken"`
	IDToken      string `json:"idToken"`
	ExpiresIn    string `json:"expiresIn"`
}

type callbackOutcome struct {
	code        string
	issuer      string
	accessToken string
	idToken     string
	expiresIn   string
	err         error
}

var errCallbackForm = errors.New("the callback URL must look like http://localhost:9876/callback")

func loopbackListener(redirectURI string) (net.Listener, string, error) {
	callback, err := url.Parse(redirectURI)
	if err != nil || callback.Scheme != "http" || callback.Port() == "" {
		return nil, "", errCallbackForm
	}
	if !loopback.IsName(callback.Hostname()) {
		return nil, "", fmt.Errorf("the callback URL must point at localhost so Gostman can receive the sign-in result")
	}
	port, err := strconv.Atoi(callback.Port())
	if err != nil {
		return nil, "", errCallbackForm
	}
	listener, err := loopback.Listen(port)
	if err != nil {
		return nil, "", err
	}
	path := callback.Path
	if path == "" {
		path = "/"
	}
	return listener, path, nil
}

func readCallback(query url.Values, issuer string, implicit bool) callbackOutcome {
	received := query.Get("iss")
	switch {
	case issuer != "" && received != "" && received != issuer:
		return callbackOutcome{err: fmt.Errorf("the sign-in answer names the issuer %q instead of %q, so it was discarded", received, issuer)}
	case query.Get("error") != "":
		reason := query.Get("error_description")
		if reason == "" {
			reason = query.Get("error")
		}
		return callbackOutcome{err: fmt.Errorf("the provider refused the sign-in: %s", reason)}
	case implicit && query.Get("access_token") == "":
		return callbackOutcome{err: errors.New("the provider did not return an access token")}
	case implicit:
		return callbackOutcome{accessToken: query.Get("access_token"), idToken: query.Get("id_token"), expiresIn: query.Get("expires_in"), issuer: received}
	case query.Get("code") == "":
		return callbackOutcome{err: errors.New("the provider did not return an authorization code")}
	default:
		return callbackOutcome{code: query.Get("code"), issuer: received}
	}
}

func signInMessage(outcome callbackOutcome) string {
	if outcome.err != nil {
		return "Sign-in failed: " + outcome.err.Error() + "."
	}
	return "Signed in."
}

func isOwnState(values url.Values, state string) bool {
	return subtle.ConstantTimeCompare([]byte(values.Get("state")), []byte(state)) == 1
}

func codeHandler(outcomes chan<- callbackOutcome, state, issuer string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !isOwnState(r.URL.Query(), state) {
			http.Error(w, "this sign-in answer does not belong to a pending request", http.StatusBadRequest)
			return
		}
		outcome := readCallback(r.URL.Query(), issuer, false)
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		fmt.Fprintf(w, callbackPage, html.EscapeString(signInMessage(outcome)))
		select {
		case outcomes <- outcome:
		default:
		}
	}
}

func fragmentHandler(outcomes chan<- callbackOutcome, state, issuer string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		switch r.Method {
		case http.MethodGet:
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			io.WriteString(w, fragmentPage)
		case http.MethodPost:
			answer, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxFragmentBytes))
			values, parsed := url.ParseQuery(string(answer))
			if err != nil || parsed != nil || !isOwnState(values, state) {
				http.Error(w, "this sign-in answer does not belong to a pending request", http.StatusBadRequest)
				return
			}
			outcome := readCallback(values, issuer, true)
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			io.WriteString(w, signInMessage(outcome)+" You can close this tab and return to Gostman.")
			select {
			case outcomes <- outcome:
			default:
			}
		default:
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		}
	}
}

func awaitCallback(ctx context.Context, listener net.Listener, path, state, issuer string, implicit bool) (callbackOutcome, error) {
	outcomes := make(chan callbackOutcome, 1)
	mux := http.NewServeMux()
	if implicit {
		mux.HandleFunc(path, fragmentHandler(outcomes, state, issuer))
	} else {
		mux.HandleFunc(path, codeHandler(outcomes, state, issuer))
	}
	server := &http.Server{Handler: mux, ReadHeaderTimeout: loopback.ReadHeaderTimeout}
	go server.Serve(listener)
	defer server.Close()

	select {
	case outcome := <-outcomes:
		return outcome, outcome.err
	case <-ctx.Done():
		if errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return callbackOutcome{}, fmt.Errorf("no sign-in arrived within %d minutes", int(authorizationTimeout/time.Minute))
		}
		return callbackOutcome{}, errors.New("the sign-in was cancelled")
	}
}

func (o *OAuth) Authorize(config engine.OAuth2, variables string) (AuthorizationResult, error) {
	started, err := engine.StartAuthorization(config, variables)
	if err != nil {
		return AuthorizationResult{}, err
	}
	listener, path, err := loopbackListener(started.RedirectURI)
	if err != nil {
		return AuthorizationResult{}, err
	}
	ctx, release := o.core.Tracked(authorizationKey, authorizationTimeout)
	defer release()

	wailsruntime.BrowserOpenURL(o.core.Context(), started.URL)
	outcome, err := awaitCallback(ctx, listener, path, started.State, started.Issuer, config.Grant == engine.GrantImplicit)
	if err != nil {
		return AuthorizationResult{}, err
	}
	return AuthorizationResult{
		Code: outcome.code, CodeVerifier: started.CodeVerifier, RedirectURI: started.RedirectURI, Issuer: outcome.issuer,
		AccessToken: outcome.accessToken, IDToken: outcome.idToken, ExpiresIn: outcome.expiresIn,
	}, nil
}

func (o *OAuth) CancelAuthorization() {
	o.core.Abort(authorizationKey)
}

func (o *OAuth) FetchToken(exchange engine.TokenExchange) engine.Token {
	return engine.FetchToken(o.core.Context(), exchange, o.net.Policy())
}

func (o *OAuth) StartDeviceAuthorization(exchange engine.TokenExchange) engine.DeviceAuthorization {
	return engine.StartDeviceAuthorization(o.core.Context(), exchange, o.net.Policy())
}

func (o *OAuth) DiscoverIssuer(query engine.DiscoveryQuery) engine.Discovery {
	return engine.Discover(o.core.Context(), query, o.net.Policy())
}
