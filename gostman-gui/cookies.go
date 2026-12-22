package main

import (
	"encoding/json"
	"path/filepath"
)

const cookiesFileName = "cookies.json"

var cookiesSection = section{
	key:     "cookies",
	path:    filepath.Join(appFolder, cookiesFileName),
	carried: func(carried carriedSections) json.RawMessage { return carried.Cookies },
}

func (a *App) SaveCookies(cookies string) error {
	return saveSection(cookiesSection, cookies)
}
