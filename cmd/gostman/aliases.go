package main

import (
	"errors"
	"flag"
	"strconv"

	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const hereHint = " (use . for the folder you are in)"

type workspaceFlag struct {
	path string
}

func (w *workspaceFlag) register(flags *flag.FlagSet) {
	flags.StringVar(&w.path, "workspace", "", "")
}

func (w workspaceFlag) join(positional []string) ([]string, error) {
	switch {
	case w.path == "":
		return positional, nil
	case len(positional) > 0:
		return nil, errors.New("name the workspace once, either first or with --workspace")
	}
	return []string{w.path}, nil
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
