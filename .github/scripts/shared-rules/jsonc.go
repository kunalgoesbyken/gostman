package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	register("jsonc", func(input struct {
		Text string `json:"text"`
	}) (any, error) {
		return engine.StripJSONComments(input.Text), nil
	})
}
