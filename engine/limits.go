package engine

import (
	_ "embed"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

//go:embed limits.json
var limitsData []byte

var limits = jsonvalue.Embedded[struct {
	LowestStatus  int `json:"lowestStatus"`
	HighestStatus int `json:"highestStatus"`
	LongestHost   int `json:"longestHost"`
	PastedCurls   int `json:"pastedCurls"`
}](limitsData)
