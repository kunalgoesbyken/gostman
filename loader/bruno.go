package loader

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

var memoryConfig = importer.Config{OpenAPI: openapi.Options{Policy: engine.Policy{BlockPrivate: true}}}

var brunoMarkers = []string{"bruno.json", "opencollection.yml", "opencollection.yaml"}

func isBrunoCollection(root string) bool {
	for _, name := range brunoMarkers {
		if info, err := os.Stat(filepath.Join(root, name)); err == nil && info.Mode().IsRegular() {
			return true
		}
	}
	return false
}

func loadBruno(root string) (runner.Collection, error) {
	files, err := importer.ReadPath(root, importer.DefaultMaxBytes)
	if err != nil {
		return runner.Collection{}, fmt.Errorf("cannot read the Bruno collection: %w", err)
	}
	return convert(files, importer.FormatBruno, folderDotEnv(root), "the Bruno collection")
}

func convert(files []importer.File, format string, dotEnv map[string]string, label string) (runner.Collection, error) {
	result, err := importer.Import(context.Background(), files, format, importer.Options{InPlace: true}, memoryConfig)
	if err != nil {
		return runner.Collection{}, fmt.Errorf("cannot read %s: %w", label, err)
	}
	stored, err := result.Collection()
	if err != nil {
		return runner.Collection{}, err
	}
	collection, err := runner.FromWorkspace(stored)
	collection.DotEnv = dotEnv
	collection.Warnings = append(result.Warnings, result.Skipped...)
	return collection, err
}

func folderDotEnv(folder string) map[string]string {
	content, err := os.ReadFile(filepath.Join(folder, workspace.DotEnvName))
	if err != nil {
		return map[string]string{}
	}
	return workspace.ParseDotEnv(content)
}
