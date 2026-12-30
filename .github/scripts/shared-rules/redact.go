package main

import (
	"github.com/kunalgoesbyken/gostman/redact"
)

const secretLabel = "secret"

func init() {
	register("redact", func(input struct {
		Secrets []string `json:"secrets"`
		Text    string   `json:"text"`
	}) (any, error) {
		redactor := redact.New()
		for _, secret := range input.Secrets {
			redactor.LearnSecret(secretLabel, secret)
		}
		return redactor.Text(input.Text), nil
	})
}
