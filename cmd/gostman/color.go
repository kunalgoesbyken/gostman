package main

import (
	"flag"
	"fmt"
	"io"
	"os"
	"strconv"

	"github.com/kunalgoesbyken/gostman/runner/report"
)

const (
	colorFlag   = "color"
	noColorFlag = "no-color"

	colorAuto   = "auto"
	colorAlways = "always"
	colorNever  = "never"

	colorChoices = colorAuto + ", " + colorAlways + " or " + colorNever
)

func newFlagSet(name string) *flag.FlagSet {
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.Func(colorFlag, "", chooseColor)
	flags.BoolFunc(noColorFlag, "", func(value string) error {
		disabled, err := strconv.ParseBool(value)
		if err != nil || !disabled {
			return err
		}
		return chooseColor(colorNever)
	})
	return flags
}

func chooseColor(mode string) error {
	switch mode {
	case colorAuto:
		return nil
	case colorAlways:
		os.Unsetenv(report.NoColorVariable)
		return os.Setenv(report.ForceColorVariable, "1")
	case colorNever:
		os.Unsetenv(report.ForceColorVariable)
		return os.Setenv(report.NoColorVariable, "1")
	}
	return fmt.Errorf("choose %s", colorChoices)
}
