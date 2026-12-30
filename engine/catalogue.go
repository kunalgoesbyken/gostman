package engine

import (
	_ "embed"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

//go:embed variables.json
var catalogueJSON []byte

type catalogueFile struct {
	FakerAliases map[string]string `json:"fakerAliases"`
	Limits       expansionLimits   `json:"limits"`
}

type expansionLimits struct {
	Nesting           int `json:"nesting"`
	Expansions        int `json:"expansions"`
	RequestExpansions int `json:"requestExpansions"`
	EncodedBytes      int `json:"encodedBytes"`
}

type catalogue struct {
	aliases map[string]string
	limits  expansionLimits
}

var builtIns = loadCatalogue()

func loadCatalogue() catalogue {
	file := jsonvalue.Embedded[catalogueFile](catalogueJSON)
	return catalogue{aliases: file.FakerAliases, limits: file.Limits}
}

func (c catalogue) canonical(name string) string {
	if target, ok := c.aliases[name]; ok {
		return target
	}
	return name
}
