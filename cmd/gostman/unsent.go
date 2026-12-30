package main

import (
	"fmt"
	"io"
	"slices"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

const allowHostAdvice = "Hosts other than localhost need --allow-host."

type unsentNotes struct {
	mu        sync.Mutex
	undefined []string
	refused   *engine.Response
	other     *engine.Response
}

func (u *unsentNotes) keep(_ runner.Request, response engine.Response) {
	if response.Error == "" || response.TimedOut() {
		return
	}
	u.mu.Lock()
	defer u.mu.Unlock()
	switch {
	case len(response.Unresolved) > 0:
		for _, name := range response.Unresolved {
			if !slices.Contains(u.undefined, name) {
				u.undefined = append(u.undefined, name)
			}
		}
	case refusesHost(response):
		if u.refused == nil {
			u.refused = &response
		}
	case u.other == nil:
		u.other = &response
	}
}

func refusesHost(response engine.Response) bool {
	if response.Error != engine.ErrorBlocked || response.Localized == nil {
		return false
	}
	code := response.Localized.Code
	return code == locales.EngineBlockedHost || code == locales.EngineBlockedHostNamed
}

func (u *unsentNotes) lines(unsent int) []string {
	u.mu.Lock()
	defer u.mu.Unlock()
	lines := []string{report.Plural(unsent, "request") + " got no response."}
	if len(u.undefined) > 0 {
		lines = append(lines, report.Printable(report.Advice(u.undefined, nil)))
	}
	if u.refused != nil {
		lines = append(lines, "Not sent: "+report.Printable(u.refused.Body)+". "+allowHostAdvice)
	}
	if u.other != nil {
		lines = append(lines, report.Printable(u.other.Body))
	}
	return lines
}

func writeLines(out io.Writer, lines []string) error {
	for _, line := range lines {
		if _, err := fmt.Fprintln(out, line); err != nil {
			return err
		}
	}
	return nil
}
