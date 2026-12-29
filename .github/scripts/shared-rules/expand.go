package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	families["expand"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Variables string `json:"variables"`
			Text      string `json:"text"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		filled, err := engine.ExpandTexts([]string{input.Text}, input.Variables)
		if err != nil {
			return nil, err
		}
		return filled[0], nil
	}
}
