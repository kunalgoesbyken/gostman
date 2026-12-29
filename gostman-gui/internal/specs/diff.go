package specs

import (
	"context"
	"time"

	"github.com/kunalgoesbyken/gostman/openapi/diff"
)

const diffTimeLimit = time.Minute

func (s *Specs) DiffSpecs(query diff.Query) diff.Reply {
	ctx, cancel := context.WithTimeout(s.core.Context(), diffTimeLimit)
	defer cancel()
	return diff.Handle(ctx, query, s.options())
}
