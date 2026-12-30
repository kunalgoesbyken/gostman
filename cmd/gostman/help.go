package main

import (
	"fmt"
	"os"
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

type command struct {
	name, summary string
	run           func(arguments []string, stdout, stderr *os.File) int
}

func commands() []command {
	return []command{
		{"run", "run every request of a workspace or export, with its checks", runCommand},
		{"send", "send one saved request, or a method and a url", sendCommand},
		{"flow", "run or list the flows of a workspace", flowCommand},
		{"history", "show the recorded runs and how they trend", historyCommand},
		{"load", "load test one request", loadCommand},
		{"mcp", "serve a workspace to coding agents over MCP", mcpCommand},
		{"changes", "list the recent changes made to a workspace", changesCommand},
		{"hosts", "list or allow the hosts agents may call", hostsCommand},
		{"tui", "browse and send requests in the terminal", tuiCommand},
		{"mock", "serve the saved examples of a workspace", mockCommand},
		{"docs", "write an HTML page that documents the API", docsCommand},
		{"capture", "forward an API's traffic and save it as requests", captureCommand},
		{"relay", "host the relay for the Gostman web app", relayCommand},
		{"serve", "host the built Gostman web app", serveCommand},
		{"scan", "find secrets typed into requests and environments", scanCommand},
		{"fuzz", "send generated inputs to the operations of an OpenAPI spec", fuzzCommand},
		{"negative", "send altered copies of the saved requests and check the answers", negativeCommand},
		{"lint", "check an OpenAPI spec against style rules", lintCommand},
		{"diff", "list what changed between two OpenAPI specs", diffCommand},
		{"init", "create a workspace in a folder", initCommand},
		{"import", "turn a file from another tool into a workspace", importCommand},
		{"export", "write a workspace in another tool's format", exportCommand},
		{"version", "print the version", versionCommand},
	}
}

func findCommand(name string) (command, bool) {
	for _, command := range commands() {
		if command.name == name {
			return command, true
		}
	}
	return command{}, false
}

func isCommand(name string) bool {
	_, found := findCommand(name)
	return found
}

func commandList() string {
	var list strings.Builder
	list.WriteString("Commands:\n")
	for _, command := range commands() {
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
