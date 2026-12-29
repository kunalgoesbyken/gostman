package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/capture"
	"github.com/kunalgoesbyken/gostman/engine"
)

func init() {
	families["captureDraft"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Exchange capture.Exchange `json:"exchange"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		draft, err := input.Exchange.Draft()
		if err != nil {
			return nil, err
		}
		headers, err := headerPairs(draft.Headers)
		if err != nil {
			return nil, err
		}
		exampleHeaders := []map[string]string{}
		if draft.Examples != "" {
			var examples []struct {
				Headers []engine.HeaderEntry `json:"headers"`
			}
			if err := json.Unmarshal([]byte(draft.Examples), &examples); err != nil {
				return nil, err
			}
			exampleHeaders = pairs(examples[0].Headers)
		}
		return map[string]any{"headers": headers, "exampleHeaders": exampleHeaders}, nil
	}
}

func headerPairs(text string) ([]map[string]string, error) {
	var kept []engine.HeaderEntry
	if err := json.Unmarshal([]byte(text), &kept); err != nil {
		return nil, err
	}
	return pairs(kept), nil
}

func pairs(kept []engine.HeaderEntry) []map[string]string {
	headers := make([]map[string]string, 0, len(kept))
	for _, header := range kept {
		headers = append(headers, map[string]string{"key": header.Key, "value": header.Value})
	}
	return headers
}
