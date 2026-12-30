package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	register("placeholderSpans", func(input struct {
		Text string `json:"text"`
	}) (any, error) {
		found := []string{}
		for _, span := range engine.PlaceholderSpans(input.Text) {
			found = append(found, input.Text[span[0]:span[1]])
		}
		return found, nil
	})
}
