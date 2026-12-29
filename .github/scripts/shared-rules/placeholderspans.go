package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	families["placeholderSpans"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Text string `json:"text"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		found := []string{}
		for _, span := range engine.PlaceholderSpans(input.Text) {
			found = append(found, input.Text[span[0]:span[1]])
		}
		return found, nil
	}
}
