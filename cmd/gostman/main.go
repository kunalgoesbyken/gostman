package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"runtime/debug"
	"strings"
	"syscall"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/versioncheck"
)

const (
	exitPassed = 0
	exitFailed = 1
	exitUsage  = 2
	exitHelp   = -1
	exitUnsent = 3

	programName    = "gostman"
	flagParseError = "parse error"
	usageHint      = `Run "gostman help" to see the commands and flags.`
	commandHint    = `Run "gostman %s --help" for its flags, or "gostman help" for every command.`
)

var version = "dev"

var invokedCommand string

func currentVersion() string {
	info, ok := debug.ReadBuildInfo()
	if version != "dev" || !ok || !strings.HasPrefix(info.Main.Version, "v") {
		return version
	}
	return strings.TrimPrefix(info.Main.Version, "v")
}

func main() {
	engine.ProductVersion = currentVersion()
	os.Exit(dispatch(os.Args[1:], os.Stdout, os.Stderr))
}

func misuse(stderr io.Writer, message string) int {
	if message == flag.ErrHelp.Error() {
		return exitHelp
	}
	fmt.Fprintf(stderr, "%s: %s\n%s\n", programName, report.Printable(plainFlagMessage(message)), hintFor(invokedCommand))
	return exitUsage
}

func hintFor(command string) string {
	if !isCommand(command) {
		return usageHint
	}
	return fmt.Sprintf(commandHint, command)
}

func plainFlagMessage(message string) string {
	if name, found := strings.CutPrefix(message, "flag provided but not defined: -"); found {
		return fmt.Sprintf("unknown flag %s", flagName(name))
	}
	if name, found := strings.CutPrefix(message, "flag needs an argument: -"); found {
		return fmt.Sprintf("%s needs a value", flagName(name))
	}
	rest, found := strings.CutPrefix(message, "invalid value ")
	value, flagPart, split := strings.Cut(rest, " for flag -")
	name, reason, named := strings.Cut(flagPart, ":")
	if !found || !split || !named {
		return message
	}
	plain := fmt.Sprintf("%s is not a valid value for %s", value, flagName(name))
	if reason = strings.TrimSpace(reason); reason == "" || reason == flagParseError {
		return plain
	}
	return plain + ": " + reason
}

func flagName(name string) string {
	if len(name) == 1 {
		return "-" + name
	}
	return "--" + name
}

func asksForHelp(arguments []string) bool {
	for _, argument := range arguments {
		if argument == "--" {
			return false
		}
		if !strings.HasPrefix(argument, "-") {
			continue
		}
		name, _, _ := strings.Cut(strings.TrimPrefix(strings.TrimPrefix(argument, "-"), "-"), "=")
		if name == "h" || name == "help" {
			return true
		}
	}
	return false
}

func interruptContext() (context.Context, func()) {
	ctx, release := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	context.AfterFunc(ctx, release)
	return ctx, release
}

func dispatch(arguments []string, stdout, stderr *os.File) int {
	if len(arguments) == 0 {
		fmt.Fprintln(stderr, commandList())
		return misuse(stderr, "name a command")
	}
	invokedCommand = arguments[0]
	code := route(arguments, stdout, stderr)
	if code != exitHelp {
		return code
	}
	fmt.Fprint(stdout, helpFor(arguments[0]))
	return exitPassed
}

func route(arguments []string, stdout, stderr *os.File) int {
	switch arguments[0] {
	case "run":
		return runCommand(arguments[1:], stdout, stderr)
	case "send":
		return sendCommand(arguments[1:], stdout, stderr)
	case "flow":
		return flowCommand(arguments[1:], stdout, stderr)
	case "history":
		return historyCommand(arguments[1:], stdout, stderr)
	case "load":
		return loadCommand(arguments[1:], stdout, stderr)
	case "mcp":
		return mcpCommand(arguments[1:], stdout, stderr)
	case "changes":
		return changesCommand(arguments[1:], stdout, stderr)
	case "hosts":
		return hostsCommand(arguments[1:], stdout, stderr)
	case "mock":
		return mockCommand(arguments[1:], stdout, stderr)
	case "tui":
		return tuiCommand(arguments[1:], stdout, stderr)
	case "docs":
		return docsCommand(arguments[1:], stdout, stderr)
	case "capture":
		return captureCommand(arguments[1:], stdout, stderr)
	case "relay":
		return relayCommand(arguments[1:], stdout, stderr)
	case "serve":
		return serveCommand(arguments[1:], stdout, stderr)
	case "scan":
		return scanCommand(arguments[1:], stdout, stderr)
	case "fuzz":
		return fuzzCommand(arguments[1:], stdout, stderr)
	case "negative":
		return negativeCommand(arguments[1:], stdout, stderr)
	case "lint":
		return lintCommand(arguments[1:], stdout, stderr)
	case "diff":
		return diffCommand(arguments[1:], stdout, stderr)
	case "import":
		return importCommand(arguments[1:], stdout, stderr)
	case "export":
		return exportCommand(arguments[1:], stdout, stderr)
	case "init":
		return initCommand(arguments[1:], stdout, stderr)
	case "version", "--version":
		if asksForHelp(arguments[1:]) {
			return exitHelp
		}
		fmt.Fprintln(stdout, currentVersion())
		if notice := versioncheck.OwnNotice(currentVersion()); notice != "" {
			fmt.Fprintf(stderr, "%s: %s\n", programName, notice)
		}
		return exitPassed
	case "help", "--help", "-h":
		topic := strings.Join(arguments[1:min(len(arguments), 2)], "")
		if topic != "" && topic != "help" && !strings.HasPrefix(topic, "-") && !isCommand(topic) {
			return unknownCommand(stderr, topic)
		}
		fmt.Fprint(stdout, helpFor(topic))
		return exitPassed
	default:
		return unknownCommand(stderr, arguments[0])
	}
}

func unknownCommand(stderr io.Writer, name string) int {
	fmt.Fprintln(stderr, commandList())
	return misuse(stderr, fmt.Sprintf("unknown command %q", name))
}
