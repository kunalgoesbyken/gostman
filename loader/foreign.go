package loader

import (
	"fmt"
	"path/filepath"
	"strings"

	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/runner"
)

var openableFormats = map[string]bool{
	importer.FormatPostman:  true,
	importer.FormatInsomnia: true,
	importer.FormatHTTP:     true,
	importer.FormatHurl:     true,
}

func loadForeign(path string, content []byte, reason error) (runner.Collection, error) {
	text, err := importer.DecodeText(content)
	if err != nil {
		return runner.Collection{}, notAnExport(path, "", reason)
	}
	if strings.TrimSpace(text) == "" {
		return runner.Collection{}, fmt.Errorf("%s is empty", path)
	}
	name := filepath.Base(path)
	format := importer.Recognize(name, text)
	if !openableFormats[format] {
		return runner.Collection{}, notAnExport(path, format, reason)
	}
	dotEnv := map[string]string{}
	if format == importer.FormatHTTP {
		dotEnv = folderDotEnv(filepath.Dir(path))
	}
	collection, err := convert([]importer.File{{Name: name, Text: text}}, format, dotEnv, "the "+format+" file")
	if err != nil {
		return runner.Collection{}, fmt.Errorf("%s: %w", path, err)
	}
	if len(collection.Requests) == 0 {
		return runner.Collection{}, fmt.Errorf("%s has no requests to run", path)
	}
	return collection, nil
}

func notAnExport(path, format string, reason error) error {
	if format != "" && format != importer.FormatGostman {
		return fmt.Errorf("%s is in the %s format, not a Gostman export. Run gostman import %s --out <folder> first, then use that folder", path, format, quotedPath(path))
	}
	return fmt.Errorf("%s is not a Gostman export: %w", path, reason)
}
