package main

import (
	"fmt"
	"io"

	"github.com/kunalgoesbyken/gostman/runner/report"
)

func firstMentions(warned map[string]bool, names []string) []string {
	var fresh []string
	for _, name := range names {
		if !warned[name] {
			warned[name] = true
			fresh = append(fresh, name)
		}
	}
	return fresh
}

func warnUnresolved(stderr io.Writer, label string, names, secret []string) {
	if len(names) == 0 {
		return
	}
	if label != "" {
		label += ": "
	}
	fmt.Fprintf(stderr, "warning: %s\n", oneLine(label+report.Advice(names, secret)))
}
