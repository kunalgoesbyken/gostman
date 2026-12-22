package main

import (
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
)

func (a *App) OpenAPI(query openapi.Query) openapi.Reply {
	return openapi.Handle(a.context(), query, openapi.Options{Policy: a.policy(), AllowFiles: true, MaxBytes: importer.DefaultMaxBytes})
}
