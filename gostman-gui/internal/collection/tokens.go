package collection

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
)

type oauthTokens struct {
	AccessToken  string `json:"accessToken"`
	RefreshToken string `json:"refreshToken"`
	IDToken      string `json:"idToken,omitempty"`
	ExpiresAt    int64  `json:"expiresAt"`
	Issuer       string `json:"issuer"`
	Environment  string `json:"environment,omitempty"`
}

func issuerOf(request workspace.Request) string {
	config := request.Auth.OAuth2
	parts := []string{request.URL, config.TokenURL, config.AuthURL, config.ClientID}
	if config.Params != "" {
		parts = append(parts, config.Params)
	}
	identity := strings.Join(parts, "\n")
	digest := sha256.Sum256([]byte(identity))
	return hex.EncodeToString(digest[:])
}

func (m workspaceMemory) withTokens(request workspace.Request) workspace.Request {
	tokens := m.Tokens[request.Id]
	if tokens.Issuer != issuerOf(request) {
		return request
	}
	request.Auth.OAuth2.AccessToken = tokens.AccessToken
	request.Auth.OAuth2.RefreshToken = tokens.RefreshToken
	request.Auth.OAuth2.IDToken = tokens.IDToken
	request.Auth.OAuth2.ExpiresAt = tokens.ExpiresAt
	request.Auth.OAuth2.TokenEnvironment = tokens.Environment
	return request
}

func (m *workspaceMemory) keepTokens(requests []workspace.Request) {
	if m.Tokens == nil {
		m.Tokens = map[string]oauthTokens{}
	}
	for _, request := range requests {
		config := request.Auth.OAuth2
		if config.AccessToken == "" && config.RefreshToken == "" {
			delete(m.Tokens, request.Id)
			continue
		}
		m.Tokens[request.Id] = oauthTokens{
			AccessToken:  config.AccessToken,
			RefreshToken: config.RefreshToken,
			IDToken:      config.IDToken,
			ExpiresAt:    config.ExpiresAt,
			Issuer:       issuerOf(request),
			Environment:  config.TokenEnvironment,
		}
	}
}
