package main

import (
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
)

func (a *App) Import(query importer.Query) importer.Reply {
	return importer.Handle(a.context(), query, importer.Config{OpenAPI: openapi.Options{Policy: a.policy()}})
}
