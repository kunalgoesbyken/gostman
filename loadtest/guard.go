package loadtest

import (
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
)

const (
	headerLabelPrefix = "header:"
	queryLabelPrefix  = "query:"
	authLabelPrefix   = "auth:"
	schemeDivider     = " "
)

func Guard(request engine.Request) *redact.Redactor {
	guard := redact.New()
	learnAuth(guard, request.Auth)
	prepared, err := engine.Prepare(request)
	if err != nil {
		return guard
	}
	plain := plainHeaders(request)
	for _, header := range prepared.Headers {
		learnHeader(guard, header, plain)
	}
	learnAddress(guard, prepared.URL)
	return guard
}

func learnAuth(guard *redact.Redactor, auth engine.Auth) {
	for _, secret := range auth.Secrets() {
		if *secret.Value != "" {
			guard.LearnSecret(authLabelPrefix+secret.Guard, *secret.Value)
		}
	}
	auth.OAuth2.MapSecretParams(func(name, value string) string {
		if value != "" {
			guard.LearnSecret(authLabelPrefix+"oauth2.param."+strings.ToLower(name), value)
		}
		return value
	})
}

func plainHeaders(request engine.Request) map[string]bool {
	resolved, err := engine.Resolve(request)
	if err != nil {
		return nil
	}
	expansion, err := engine.NewExpansion(resolved.Variables)
	if err != nil {
		return nil
	}
	return expansion.PlainHeaders(resolved.Headers)
}

func learnHeader(guard *redact.Redactor, header engine.HeaderEntry, plain map[string]bool) {
	if !redact.IsSecretHeader(header.Key, plain[strings.ToLower(strings.TrimSpace(header.Key))]) {
		return
	}
	_, credential, found := strings.Cut(strings.TrimSpace(header.Value), schemeDivider)
	if !found {
		credential = header.Value
	}
	guard.LearnSecret(headerLabelPrefix+strings.ToLower(header.Key), credential)
}

func learnAddress(guard *redact.Redactor, address string) {
	parsed, err := url.Parse(address)
	if err != nil {
		return
	}
	for name, values := range parsed.Query() {
		learnQuery(guard, name, values)
	}
	if password, set := parsed.User.Password(); set {
		guard.LearnSecret(authLabelPrefix+"userinfo", password)
	}
}

func learnQuery(guard *redact.Redactor, name string, values []string) {
	if !redact.IsSensitiveName(name) {
		return
	}
	for _, value := range values {
		guard.LearnSecret(queryLabelPrefix+name, value)
	}
}
