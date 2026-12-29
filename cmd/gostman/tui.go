package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/kerberos"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/tui"
	"github.com/kunalgoesbyken/gostman/versioncheck"
	"github.com/kunalgoesbyken/gostman/workspace"
	"github.com/mattn/go-isatty"
)

var errNeedsTerminal = errors.New("tui needs a terminal: run it from an interactive shell, not with input or output redirected")

func isTerminal(file *os.File) bool {
	return isatty.IsTerminal(file.Fd())
}

type tuiInvocation struct {
	path           string
	environment    string
	variables      map[string]string
	allowProtected bool
	trust          bool
	theme          string
	files          localAccess
	aws            awsAccess
	network        *networkSettings
	signIn         signInFlags
	extras         runExtras
	delay          time.Duration
	keep           bool
	options        runner.Options
}

func parseTUI(arguments []string) (tuiInvocation, error) {
	flags := newFlagSet("tui")
	parsed := tuiInvocation{variables: map[string]string{}, options: runner.Options{}}
	flags.StringVar(&parsed.environment, "env", "", "")
	parsed.files.register(flags)
	parsed.aws.register(flags)
	variableFlags(flags, parsed.variables)
	flags.BoolVar(&parsed.allowProtected, "allow-protected", false, "")
	flags.BoolVar(&parsed.trust, "trust", false, "")
	flags.StringVar(&parsed.theme, "theme", "", "")
	parsed.network = networkFlags(flags)
	parsed.signIn.register(flags)
	keepFlag(flags, &parsed.keep, false)
	parsed.extras.registerRows(flags, &parsed.options)
	flags.BoolVar(&parsed.options.Bail, "bail", false, "")
	flags.IntVar(&parsed.options.Retry, "retry", 0, "")
	timeValue(flags, "delay", &parsed.delay, time.Millisecond)
	var named workspaceFlag
	named.register(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err == nil {
		positional, err = named.join(positional)
	}
	if err == nil && len(positional) > 1 {
		err = errors.New("name one workspace folder, Bruno folder or export file")
	}
	if err == nil {
		err = parsed.network.check()
	}
	if err == nil {
		err = tui.CheckTheme(parsed.theme)
	}
	if err == nil {
		err = parsed.extras.validate(parsed.options)
	}
	if err == nil {
		parsed.options.Delay = parsed.delay
		err = parsed.extras.loadData(&parsed.options)
	}
	if err == nil {
		err = parsed.options.CheckIterations()
	}
	if err != nil {
		return parsed, err
	}
	parsed.path = currentFolder
	if len(positional) == 1 {
		parsed.path = positional[0]
	}
	return parsed, nil
}

func startupNotice(notes ...string) string {
	return strings.Join(slices.DeleteFunc(notes, func(note string) bool { return note == "" }), "; ")
}

func tuiCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseTUI(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	path := parsed.path
	stored, err := loader.Load(path)
	if err != nil {
		return complain(stderr, err)
	}
	if !isTerminal(os.Stdin) || !isTerminal(stdout) {
		return complain(stderr, errNeedsTerminal)
	}
	loaded, err := parsed.network.network(stored)
	if err != nil {
		return complain(stderr, err)
	}
	token, err := parsed.signIn.token()
	if err != nil {
		return complain(stderr, err)
	}
	access := runner.Access{AWSProfiles: parsed.aws.profiles(loaded), Kerberos: kerberos.Open}
	parsed.files.grant(&access, path)
	policy := runner.Options{Transport: runner.Transport{Network: loaded}, Access: access}.Policy()
	root, editable := path, false
	if isFolder(path) {
		editable = workspace.IsWorkspace(path)
	} else {
		root = filepath.Dir(path)
	}
	warnings := tui.NewWarnings(stderr)
	config := tui.Config{Root: root, Source: path, Stored: stored, Policy: policy, Environment: parsed.environment, Variables: parsed.variables, AllowProtected: parsed.allowProtected, TrustGit: parsed.trust, Theme: parsed.theme, HistoryEntries: responses.HistoryEntries(responses.ArchiveIn(responses.DataFolder())), Editable: editable, Notice: startupNotice(versioncheck.OwnNotice(currentVersion()), shortDataNotice(parsed.options)), SignIn: token, Run: parsed.options, Warnings: warnings}
	if parsed.keep {
		keeper := responseKeeper(responses.SourceCLI, "tui", warnings)
		defer keeper.Close()
		config.Keep = keeping(keeper)
	}
	if err := tui.Run(config); err != nil {
		return complain(stderr, fmt.Errorf("tui: %w", err))
	}
	return exitPassed
}
