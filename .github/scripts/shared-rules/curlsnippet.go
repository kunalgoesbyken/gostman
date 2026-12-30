package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	register("curlSnippet", func(input struct {
		Prepared engine.Prepared `json:"prepared"`
		Options  engine.Options  `json:"options"`
	}) (any, error) {
		return input.Prepared.CurlSpec(input.Options).Command(), nil
	})
}
