package scan

import "github.com/kunalgoesbyken/gostman/engine"

func (s *scanner) auth(at site, auth engine.Auth) {
	check := literal(literalRule)
	for _, secret := range auth.Secrets() {
		s.examine(at, secret.Scan, *secret.Value, check)
	}
}
