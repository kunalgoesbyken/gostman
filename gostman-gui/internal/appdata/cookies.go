package appdata

import (
	"encoding/json"
	"path/filepath"
)

const cookiesFileName = "cookies.json"

var cookiesSection = section{
	key:     "cookies",
	path:    filepath.Join(Dir, cookiesFileName),
	durable: true,
	carried: func(carried carriedSections) json.RawMessage { return carried.Cookies },
}

func (Sections) SaveCookies(cookies string) error {
	return saveSection(cookiesSection, cookies)
}
