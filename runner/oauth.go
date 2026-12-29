package runner

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	expiryMargin = 30 * time.Second
	SignInNeeded = "This request uses an OAuth 2 grant that needs a sign-in in a browser. " +
		"Pass a token with --oauth-token-env or --oauth-refresh-token-env, or use the client credentials or password grant."
	signInEnded = "The OAuth 2 sign-in has ended: the provider refused to renew the token (%s). " +
		"Sign in again and pass a new token with --oauth-token-env or --oauth-refresh-token-env."
	storedKept = "%w A passed token does not replace a stored one when the collection signs in to more than one provider, " +
		"or when the token URL or client ID uses a variable and a folder or request sets its own variables."
)

var repeatableMethods = []string{http.MethodGet, http.MethodHead, http.MethodOptions, http.MethodTrace, http.MethodPut, http.MethodDelete, engine.MethodQuery}

type tokenCache map[engine.OAuth2]engine.OAuth2

func TokenIdentity(config engine.OAuth2) engine.OAuth2 {
	config = config.WithoutTokens()
	config.HeaderPrefix = ""
	return config
}

func (c tokenCache) recall(config engine.OAuth2) engine.OAuth2 {
	cached, ok := c[TokenIdentity(config)]
	if !ok {
		return config
	}
	config.AccessToken = cached.AccessToken
	config.RefreshToken = cached.RefreshToken
	config.IDToken = cached.IDToken
	config.ExpiresAt = cached.ExpiresAt
	return config
}

type signInProvider struct{ address, clientID string }

func providerOf(config engine.OAuth2) signInProvider {
	address := config.TokenURL
	if address == "" {
		address = config.AuthURL
	}
	return signInProvider{address: strings.TrimSpace(address), clientID: strings.TrimSpace(config.ClientID)}
}

func (p signInProvider) isTemplated() bool {
	return strings.Contains(p.address+p.clientID, "{{")
}

func definesValues(text string) bool {
	values, err := parseVariables(text)
	return err != nil || len(values) > 0
}

func signInProviders(stored Collection) map[signInProvider]bool {
	providers := map[signInProvider]bool{}
	note := func(auth engine.Auth) {
		if auth.Type == engine.AuthOAuth2 && auth.OAuth2.NeedsSignIn() {
			providers[providerOf(auth.OAuth2)] = true
		}
	}
	note(stored.Settings.Auth)
	hasLocalValues := slices.ContainsFunc(stored.Environments, func(e Environment) bool { return e.FolderId != "" })
	for _, folder := range stored.Folders {
		note(folder.Auth)
		hasLocalValues = hasLocalValues || definesValues(folder.Variables) || definesValues(folder.CollectionVariables)
	}
	for _, raw := range stored.Requests {
		var request struct {
			Auth engine.Auth `json:"auth"`
			Vars string      `json:"vars"`
		}
		if json.Unmarshal(raw, &request) == nil {
			note(request.Auth)
			hasLocalValues = hasLocalValues || len(sentRows(request.Vars)) > 0
		}
	}
	for provider := range providers {
		if hasLocalValues && provider.isTemplated() {
			return nil
		}
	}
	return providers
}

func (c *shared) keepsStored(config engine.OAuth2) bool {
	hasOwn := config.AccessToken != "" || config.RefreshToken != ""
	return hasOwn && c.signIn != (engine.Token{}) && !c.isOnlyProvider(providerOf(config))
}

func (c *shared) withGiven(config engine.OAuth2) (engine.OAuth2, bool) {
	given := c.signIn
	isGiven := given.AccessToken != "" || given.RefreshToken != ""
	isTried := given.AccessToken == config.AccessToken && given.RefreshToken == config.RefreshToken
	if !config.NeedsSignIn() || !isGiven || isTried {
		return config, false
	}
	if c.keepsStored(config) {
		return config, false
	}
	config.AccessToken = given.AccessToken
	config.RefreshToken = given.RefreshToken
	config.IDToken = ""
	config.ExpiresAt = 0
	return config, true
}

func (c *shared) seeded(config engine.OAuth2) engine.OAuth2 {
	if config.RefreshToken != "" || isTokenFresh(config, time.Now()) {
		return config
	}
	config, _ = c.withGiven(config)
	return config
}

func (c tokenCache) remember(config engine.OAuth2) {
	c[TokenIdentity(config)] = config
}

func isTokenFresh(config engine.OAuth2, now time.Time) bool {
	if engine.SentToken(config) == "" {
		return false
	}
	return config.ExpiresAt == 0 || config.ExpiresAt-expiryMargin.Milliseconds() > now.UnixMilli()
}

func (s *session) exchange(ctx context.Context, config engine.OAuth2, request Request, refresh bool) (engine.OAuth2, error) {
	scope, withheld := s.tokenScope(config, request)
	token := engine.FetchToken(ctx, engine.TokenExchange{
		Config:    config,
		Variables: scope,
		Options:   request.Options,
		Refresh:   refresh,
	}, s.policy)
	if token.Error != "" && len(withheld) > 0 {
		return config, &withheldError{message: token.Error, names: withheld}
	}
	if token.Error != "" {
		return config, errors.New(token.Error)
	}
	config.AccessToken = token.AccessToken
	config.RefreshToken = token.RefreshToken
	config.IDToken = token.IDToken
	config.ExpiresAt = token.ExpiresAt
	return config, nil
}

func (s *session) renewToken(ctx context.Context, config engine.OAuth2, request Request) (engine.OAuth2, error) {
	failure := errors.New(SignInNeeded)
	if config.RefreshToken != "" {
		renewed, err := s.exchange(ctx, config, request, true)
		if err == nil {
			return renewed, nil
		}
		failure = fmt.Errorf(signInEnded, err)
	}
	if !config.NeedsSignIn() {
		return s.exchange(ctx, config, request, false)
	}
	given, ok := s.common.withGiven(config)
	if !ok && s.common.keepsStored(config) {
		return config, fmt.Errorf(storedKept, failure)
	}
	if !ok {
		return config, failure
	}
	if isTokenFresh(given, time.Now()) {
		return given, nil
	}
	renewed, err := s.exchange(ctx, given, request, true)
	if err != nil {
		return config, fmt.Errorf(signInEnded, err)
	}
	return renewed, nil
}

func (s *session) withFreshToken(ctx context.Context, request Request) (Request, bool, error) {
	effective := engine.InheritedAuth(request.Auth, request.layers())
	if effective.Type != engine.AuthOAuth2 {
		return request, false, nil
	}
	request.Auth = effective
	if !s.signable(request) {
		request.Auth.OAuth2 = effective.OAuth2.WithoutTokens()
		return request, false, nil
	}
	s.common.signInMu.Lock()
	defer s.common.signInMu.Unlock()
	config := s.common.seeded(s.common.recall(request.Auth.OAuth2))
	isRenewed := !isTokenFresh(config, time.Now())
	if isRenewed {
		renewed, err := s.renewToken(ctx, config, request)
		if err != nil {
			return request, false, err
		}
		config = renewed
		s.common.remember(config)
	}
	request.Auth.OAuth2 = config
	return request, isRenewed, nil
}

func isChallenged(response engine.Response) bool {
	return slices.ContainsFunc(response.Headers, func(header engine.HeaderEntry) bool {
		return strings.EqualFold(header.Key, "WWW-Authenticate")
	})
}

func (s *session) isRefusedToken(request Request, response engine.Response) bool {
	config := request.Auth.OAuth2
	_, hasGiven := s.common.withGiven(config)
	return request.Auth.Type == engine.AuthOAuth2 &&
		request.Method != grpcMethod && request.Method != mcpMethod && !request.Options.Stream &&
		response.Error == "" && response.StatusCode == http.StatusUnauthorized &&
		(config.RefreshToken != "" || !config.NeedsSignIn() || hasGiven) &&
		(slices.Contains(repeatableMethods, strings.ToUpper(request.Method)) || isChallenged(response)) &&
		s.signable(request)
}

func (s *session) renewRefusedToken(ctx context.Context, request Request) (Request, error) {
	s.common.signInMu.Lock()
	defer s.common.signInMu.Unlock()
	sent := request.Auth.OAuth2
	config := s.common.recall(sent)
	if config.AccessToken == sent.AccessToken {
		renewed, err := s.renewToken(ctx, config, request)
		if err != nil {
			return request, err
		}
		config = renewed
		s.common.remember(config)
	}
	request.Auth.OAuth2 = config
	return request, nil
}
