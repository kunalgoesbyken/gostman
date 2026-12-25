package main

import (
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/capture"
	"github.com/kunalgoesbyken/gostman/loadtest"
	"github.com/kunalgoesbyken/gostman/mock"
	"github.com/kunalgoesbyken/gostman/monitor"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	usageHeading     = "Usage:"
	exitCodesHeading = "Exit codes:"
	everyCommandHint = `Run "gostman help <command>" for one command ("gostman help run" for the
flags that say "as for run"), or "gostman help" for every command.`
)

var usage = strings.NewReplacer(
	"[[maxIterations]]", strconv.Itoa(runner.MaxIterations),
	"[[defaultKeep]]", strconv.Itoa(monitor.DefaultKeep),
	"[[keptPerRequest]]", strconv.Itoa(responses.Defaults.PerRequest),
	"[[keptMegabytes]]", strconv.FormatInt(responses.Defaults.BodyMegabytes, 10),
	"[[maxBody]]", strconv.Itoa(agent.DefaultBodyBytes),
	"[[loadConcurrency]]", strconv.Itoa(loadtest.DefaultConcurrency),
	"[[loadMaxConcurrency]]", strconv.Itoa(loadtest.MaxConcurrency),
	"[[loadDuration]]", fmt.Sprintf("%ds", int(loadtest.DefaultDuration/time.Second)),
	"[[loadMaxDuration]]", fmt.Sprintf("%dm", int(loadtest.MaxDuration/time.Minute)),
	"[[loadMaxRequests]]", strconv.Itoa(loadtest.MaxRequests),
	"[[loadFailStatus]]", strconv.Itoa(loadtest.DefaultFailureFrom),
	"[[mockPort]]", strconv.Itoa(mock.DefaultPort),
	"[[capturePort]]", strconv.Itoa(capture.DefaultPort),
	"[[logoKilobytes]]", strconv.Itoa(docsLimits.LogoBytes>>10),
).Replace(usageTemplate)

func isHeading(line string) bool {
	return line != "" && !strings.HasPrefix(line, " ")
}

func section(lines []string, heading string) []string {
	start := slices.Index(lines, heading)
	if start < 0 {
		return nil
	}
	end := start + 1
	for end < len(lines) && !isHeading(lines[end]) {
		end++
	}
	return slices.Clone(lines[start:end])
}

func usageLinesOf(lines []string, command string) []string {
	prefix := "  " + programName + " " + command
	kept := []string{usageHeading}
	for _, line := range section(lines, usageHeading) {
		if line == prefix || strings.HasPrefix(line, prefix+" ") {
			kept = append(kept, line)
		}
	}
	return kept
}

func helpFor(command string) string {
	if !isHeading(command) {
		return usage
	}
	lines := strings.Split(usage, "\n")
	described := section(lines, command)
	if described == nil {
		return usage
	}
	parts := []string{
		strings.Join(usageLinesOf(lines, command), "\n"),
		strings.TrimRight(strings.Join(described, "\n"), "\n"),
		strings.TrimRight(strings.Join(section(lines, exitCodesHeading), "\n"), "\n"),
		everyCommandHint,
	}
	return strings.Join(parts, "\n\n") + "\n"
}
