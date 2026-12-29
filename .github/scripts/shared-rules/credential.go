package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/scan"
	"github.com/kunalgoesbyken/gostman/workspace"
)

func init() {
	families["credential"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Value string `json:"value"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		rows, err := json.Marshal([]map[string]any{{"key": "X-Note", "value": input.Value, "enabled": true}})
		if err != nil {
			return nil, err
		}
		report := scan.Scan(workspace.Collection{Requests: []workspace.Request{{Id: "r", Headers: string(rows)}}}, scan.Options{})
		return len(report.Findings) > 0, nil
	}
}
