package main

import (
	"flag"
	"fmt"
	"io"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner"
)

func keepFlag(flags *flag.FlagSet, keep *bool, byDefault bool) {
	flags.BoolVar(keep, "keep-responses", byDefault, "")
}

func responseKeeper(kind, name string, stderr io.Writer) *responses.Keeper {
	return responses.NewKeeper(responses.Source{Kind: kind, Name: name}, func(err error) {
		fmt.Fprintf(stderr, "warning: responses could not be kept for the app: %s\n", err)
	})
}

func keeping(keeper *responses.Keeper) func(runner.Request, engine.Response) {
	return func(request runner.Request, response engine.Response) {
		keeper.Keep(request, response)
	}
}
