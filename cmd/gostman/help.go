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
	everyFlagHeading = "Flags of every command:"
	everyCommandHint = `Run "gostman help <command>" for one command ("gostman help run" for the
flags that say "as for run"), or "gostman help" for every command.`
)

var commandSummaries = []struct{ name, summary string }{
	{"run", "run every request of a workspace or export, with its checks"},
	{"send", "send one saved request, or a method and a url"},
	{"flow", "run or list the flows of a workspace"},
	{"history", "show the recorded runs and how they trend"},
	{"load", "load test one request"},
	{"mcp", "serve a workspace to coding agents over MCP"},
	{"changes", "list the recent changes made to a workspace"},
	{"hosts", "list or allow the hosts agents may call"},
	{"tui", "browse and send requests in the terminal"},
	{"mock", "serve the saved examples of a workspace"},
	{"docs", "write an HTML page that documents the API"},
	{"capture", "forward an API's traffic and save it as requests"},
	{"relay", "host the relay for the Gostman web app"},
	{"serve", "host the built Gostman web app"},
	{"scan", "find secrets typed into requests and environments"},
	{"fuzz", "send generated inputs to the operations of an OpenAPI spec"},
	{"negative", "send altered copies of the saved requests and check the answers"},
	{"lint", "check an OpenAPI spec against style rules"},
	{"diff", "list what changed between two OpenAPI specs"},
	{"init", "create a workspace in a folder"},
	{"import", "turn a file from another tool into a workspace"},
	{"export", "write a workspace in another tool's format"},
	{"version", "print the version"},
}

func isCommand(name string) bool {
	return slices.ContainsFunc(commandSummaries, func(command struct{ name, summary string }) bool {
		return command.name == name
	})
}

func commandList() string {
	var list strings.Builder
	list.WriteString("Commands:\n")
	for _, command := range commandSummaries {
		fmt.Fprintf(&list, "  %-9s %s\n", command.name, command.summary)
	}
	return list.String()
}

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
		return commandList() + "\n" + usage
	}
	lines := strings.Split(usage, "\n")
	described := section(lines, command)
	if described == nil {
		return commandList() + "\n" + usage
	}
	parts := []string{
		strings.Join(usageLinesOf(lines, command), "\n"),
		strings.TrimRight(strings.Join(described, "\n"), "\n"),
		strings.TrimRight(strings.Join(section(lines, everyFlagHeading), "\n"), "\n"),
		strings.TrimRight(strings.Join(section(lines, exitCodesHeading), "\n"), "\n"),
		everyCommandHint,
	}
	return strings.Join(parts, "\n\n") + "\n"
}
