package scan

import "github.com/kunalgoesbyken/gostman/engine"

const oauthParamLabel = "oauth2 parameter"

func (s *scanner) auth(at site, auth engine.Auth) {
	check := literal(literalRule)
	for _, secret := range auth.Secrets() {
		s.examine(at, secret.Scan, *secret.Value, check)
	}
	s.rows(at, oauthParamLabel, auth.OAuth2.Params, named)
}
