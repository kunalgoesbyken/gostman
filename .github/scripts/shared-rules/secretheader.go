package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/redact"
)

func init() {
	families["secretHeader"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Header string `json:"header"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		return redact.IsSecretHeader(input.Header, false), nil
	}
}
