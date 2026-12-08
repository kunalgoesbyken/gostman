package kerberos

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	domainSeparator = `\`
	realmSeparator  = "@"
)

func Open(spec engine.KerberosSpec) (engine.KerberosSession, error) {
	return start(spec)
}

func splitUser(username, realm string) (string, string) {
	username, realm = strings.TrimSpace(username), strings.TrimSpace(realm)
	if domain, user, found := strings.Cut(username, domainSeparator); found {
		return user, domain
	}
	if user, domain, found := strings.Cut(username, realmSeparator); found {
		return user, domain
	}
	return username, realm
}
