package main

import (
	"github.com/kunalgoesbyken/gostman/redact"
)

func init() {
	register("secretHeader", func(input struct {
		Header string `json:"header"`
	}) (any, error) {
		return redact.IsSecretHeader(input.Header, false), nil
	})
}
