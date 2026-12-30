package main

import (
	"errors"
	"flag"
	"strconv"

	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const hereHint = " (use . for the folder you are in)"

func parseWithWorkspace(flags *flag.FlagSet, arguments []string) ([]string, error) {
	var path string
	flags.StringVar(&path, "workspace", "", "")
	positional, err := parseInterspersed(flags, arguments)
	switch {
	case err != nil || path == "":
		return positional, err
	case len(positional) > 0:
		return nil, errors.New("name the workspace once, either first or with --workspace")
	}
	return []string{path}, nil
}

func inThisFolder(positional []string) []string {
	if len(positional) == 0 && workspace.IsWorkspace(currentFolder) {
		return []string{currentFolder}
	}
	return positional
}

func jsonFlag(flags *flag.FlagSet, choose func(format string)) {
	flags.BoolFunc("json", "", func(value string) error {
		on, err := strconv.ParseBool(value)
		if err == nil && on {
			choose(report.FormatJSON)
		}
		return err
	})
}
