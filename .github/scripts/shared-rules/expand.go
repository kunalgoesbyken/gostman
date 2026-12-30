package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	register("expand", func(input struct {
		Variables string `json:"variables"`
		Text      string `json:"text"`
	}) (any, error) {
		filled, err := engine.ExpandTexts([]string{input.Text}, input.Variables)
		if err != nil {
			return nil, err
		}
		return filled[0], nil
	})
}
