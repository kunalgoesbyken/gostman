package workspace

import (
	_ "embed"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

//go:embed limits.json
var limitsData []byte

var limits = jsonvalue.Embedded[struct {
	OrderStep     int64 `json:"orderStep"`
	CommentAuthor int   `json:"commentAuthor"`
	ModuleFiles   int   `json:"moduleFiles"`
	ModuleBytes   int   `json:"moduleBytes"`
}](limitsData)

var (
	OrderStep          = limits.OrderStep
	CommentAuthorLimit = limits.CommentAuthor
	MaxModuleFiles     = limits.ModuleFiles
	MaxModuleBytes     = limits.ModuleBytes
)
