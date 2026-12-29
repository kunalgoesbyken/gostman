package specs

import (
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
)

func (s *Specs) OpenAPI(query openapi.Query) openapi.Reply {
	options := s.options()
	options.MaxBytes = importer.DefaultMaxBytes
	return openapi.Handle(s.core.Context(), query, options)
}
