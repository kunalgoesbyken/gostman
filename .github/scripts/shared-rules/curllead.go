package main

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

func init() {
	register("curlLead", func(input struct {
		Text string `json:"text"`
	}) (any, error) {
		entry, found := engine.LeadingCurl(input.Text)
		if !found {
			return false, nil
		}
		said := locales.Whole(entry.Err)
		return said == nil || said.Code != locales.EngineCurlNested, nil
	})
}
