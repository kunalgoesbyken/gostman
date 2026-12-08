package scan

import "github.com/kunalgoesbyken/gostman/engine"

const authLabelPrefix = "auth."

func (s *scanner) auth(at site, auth engine.Auth) {
	check := literal(literalRule)
	for _, secret := range auth.Secrets() {
		s.examine(at, authLabelPrefix+secret.Name, *secret.Value, check)
	}
}
