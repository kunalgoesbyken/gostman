package engine

import (
	"encoding/base64"
	"net/url"

	"github.com/Azure/go-ntlmssp"
	"github.com/kunalgoesbyken/gostman/locales"
)

type ntlmSession struct {
	username string
	password string
	answered bool
}

func newNTLMSession(user *url.Userinfo) proxyAuthSession {
	password, _ := user.Password()
	return &ntlmSession{username: user.Username(), password: password}
}

func (s *ntlmSession) Start() (string, error) {
	message, err := ntlmssp.NewNegotiateMessage("", "")
	if err != nil {
		return "", locales.Wrap(locales.EngineProxyNtlmFailed, nil, err)
	}
	return ntlmValue(message), nil
}

func (s *ntlmSession) Reply(challenges []string) (string, error) {
	encoded, offered := schemeChallenge(challenges, proxyNameNTLM)
	if s.answered || !offered || encoded == "" {
		return "", nil
	}
	challenge, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", locales.Wrap(locales.EngineProxyNtlmFailed, nil, err)
	}
	message, err := ntlmssp.NewAuthenticateMessage(challenge, s.username, s.password, nil)
	if err != nil {
		return "", locales.Wrap(locales.EngineProxyNtlmFailed, nil, err)
	}
	s.answered = true
	return ntlmValue(message), nil
}

func (s *ntlmSession) Close() {}

func ntlmValue(message []byte) string {
	return proxyNameNTLM + " " + base64.StdEncoding.EncodeToString(message)
}
