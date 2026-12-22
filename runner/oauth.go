package runner

import (
	"context"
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
)

var repeatableMethods = []string{http.MethodGet, http.MethodHead, http.MethodOptions, http.MethodTrace, http.MethodPut, http.MethodDelete}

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

func needsSignIn(config engine.OAuth2) bool {
	return config.Grant == engine.GrantAuthorizationCode || config.Grant == engine.GrantDeviceCode || config.Grant == engine.GrantImplicit
}

func seeded(config engine.OAuth2, given engine.Token) engine.OAuth2 {
	if !needsSignIn(config) || config.AccessToken != "" || config.RefreshToken != "" {
		return config
	}
	config.AccessToken = given.AccessToken
	config.RefreshToken = given.RefreshToken
	return config
}

func (c tokenCache) remember(config engine.OAuth2) {
	c[TokenIdentity(config)] = config
}

func isTokenFresh(config engine.OAuth2, now time.Time) bool {
	if config.AccessToken == "" {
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
	browserOnly := needsSignIn(config)
	if config.RefreshToken != "" {
		renewed, err := s.exchange(ctx, config, request, true)
		if err == nil {
			return renewed, nil
		}
		if browserOnly {
			return config, fmt.Errorf(signInEnded, err)
		}
	}
	if browserOnly {
		return config, errors.New(SignInNeeded)
	}
	return s.exchange(ctx, config, request, false)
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
	config := seeded(s.common.recall(request.Auth.OAuth2), s.common.signIn)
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
	return request.Auth.Type == engine.AuthOAuth2 &&
		request.Method != grpcMethod && request.Method != mcpMethod && !request.Options.Stream &&
		response.Error == "" && response.StatusCode == http.StatusUnauthorized &&
		(config.RefreshToken != "" || !needsSignIn(config)) &&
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
