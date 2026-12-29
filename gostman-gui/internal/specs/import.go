package specs

import (
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
)

func (s *Specs) Import(query importer.Query) importer.Reply {
	return importer.Handle(s.core.Context(), query, importer.Config{OpenAPI: openapi.Options{Policy: s.net.Policy()}})
}
