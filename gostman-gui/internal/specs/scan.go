package specs

import "github.com/kunalgoesbyken/gostman/scan"

func (s *Specs) ScanSecrets(query scan.Query) scan.Reply {
	return scan.Handle(query)
}
