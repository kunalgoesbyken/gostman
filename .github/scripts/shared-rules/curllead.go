package main

import (
	"encoding/json"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

func init() {
	families["curlLead"] = func(raw json.RawMessage) (any, error) {
		var input struct {
			Text string `json:"text"`
		}
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		entry, found := engine.LeadingCurl(input.Text)
		if !found {
			return false, nil
		}
		said := locales.Whole(entry.Err)
		return said == nil || said.Code != locales.EngineCurlNested, nil
	}
}
