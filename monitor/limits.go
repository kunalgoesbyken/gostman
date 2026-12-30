package monitor

import (
	_ "embed"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

//go:embed limits.json
var limitsData []byte

var maxText = jsonvalue.Embedded[struct {
	MaxTextLength int `json:"maxTextLength"`
}](limitsData).MaxTextLength
