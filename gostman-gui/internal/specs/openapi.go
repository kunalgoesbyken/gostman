package specs

import (
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
)

func (s *Specs) OpenAPI(query openapi.Query) openapi.Reply {
	return openapi.Handle(s.core.Context(), query, openapi.Options{Policy: s.net.Policy(), AllowFiles: true, MaxBytes: importer.DefaultMaxBytes})
}
