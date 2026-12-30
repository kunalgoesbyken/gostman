package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/redact"
)

const secretLabel = "secret"

func init() {
	families["redact"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Secrets []string `json:"secrets"`
			Text    string   `json:"text"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		redactor := redact.New()
		for _, secret := range input.Secrets {
			redactor.LearnSecret(secretLabel, secret)
		}
		return redactor.Text(input.Text), nil
	}
}
