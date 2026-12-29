package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	families["jsonc"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Text string `json:"text"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		return engine.StripJSONComments(input.Text), nil
	}
}
