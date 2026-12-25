package appdata

import (
	"encoding/json"
	"path/filepath"
)

const historyFileName = "history.json"

var historySection = section{
	key:     "history",
	path:    filepath.Join(Dir, historyFileName),
	carried: func(carried carriedSections) json.RawMessage { return carried.History },
}

func (Sections) SaveHistory(history string) error {
	return saveSection(historySection, history)
}
