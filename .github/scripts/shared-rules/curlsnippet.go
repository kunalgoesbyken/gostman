package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	families["curlSnippet"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Prepared engine.Prepared `json:"prepared"`
			Options  engine.Options  `json:"options"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		return input.Prepared.CurlSpec(input.Options).Command(), nil
	}
}
