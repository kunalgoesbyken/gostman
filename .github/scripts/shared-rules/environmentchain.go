package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

func init() {
	families["environmentChain"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Environments []workspace.Environment `json:"environments"`
			Active       string                  `json:"active"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		collection := runner.Collection{Environments: input.Environments}
		var active runner.Environment
		for _, environment := range input.Environments {
			if environment.Id == input.Active {
				active = environment
			}
		}
		text, err := collection.ResolvedVariables(active)
		if err != nil {
			return nil, err
		}
		var resolved map[string]json.RawMessage
		if err := json.Unmarshal([]byte(text), &resolved); err != nil {
			return nil, err
		}
		texts := map[string]string{}
		for name, value := range resolved {
			var asString string
			if json.Unmarshal(value, &asString) == nil {
				texts[name] = asString
			} else {
				texts[name] = string(value)
			}
		}
		return texts, nil
	}
}
