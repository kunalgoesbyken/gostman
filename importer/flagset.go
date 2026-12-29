package importer

import (
	"slices"

	"github.com/kunalgoesbyken/gostman/locales"
)

type flagSet struct {
	byCode map[locales.Code][]string
	codes  []locales.Code
}

func (f *flagSet) flag(code locales.Code, name string) {
	if f.byCode == nil {
		f.byCode = map[locales.Code][]string{}
	}
	if _, seen := f.byCode[code]; !seen {
		f.codes = append(f.codes, code)
	}
	f.byCode[code] = append(f.byCode[code], name)
}

func (f *flagSet) flagUnique(code locales.Code, name string) {
	if !slices.Contains(f.byCode[code], name) {
		f.flag(code, name)
	}
}

func (f *flagSet) warnings() []string {
	texts := make([]string, len(f.codes))
	for index, code := range f.codes {
		texts[index] = flagged(code, f.byCode[code]).String()
	}
	return texts
}
