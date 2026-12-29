package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"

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

func tuiCommand(arguments []string, stdout, stderr *os.File) int {
	flags := flag.NewFlagSet("tui", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	environment := flags.String("env", "", "")
	var files localAccess
	var aws awsAccess
	files.register(flags)
	aws.register(flags)
	variables := map[string]string{}
	variableFlags(flags, variables)
	allowProtected := flags.Bool("allow-protected", false, "")
	trust := flags.Bool("trust", false, "")
	theme := flags.String("theme", "", "")
	network := networkFlags(flags)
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
		err = network.check()
	}
	if err == nil {
		err = tui.CheckTheme(*theme)
	}
	if err != nil {
		return misuse(stderr, err.Error())
	}
	path := currentFolder
	if len(positional) == 1 {
		path = positional[0]
	}
	stored, err := loader.Load(path)
	if err != nil {
		return complain(stderr, err)
	}
	if !isTerminal(os.Stdin) || !isTerminal(stdout) {
		return complain(stderr, errNeedsTerminal)
	}
	loaded, err := network.network(stored)
	if err != nil {
		return complain(stderr, err)
	}
	access := runner.Access{AWSProfiles: aws.profiles(loaded), Kerberos: kerberos.Open}
	files.grant(&access, path)
	policy := runner.Options{Transport: runner.Transport{Network: loaded}, Access: access}.Policy()
	root, editable := path, false
	if isFolder(path) {
		editable = workspace.IsWorkspace(path)
	} else {
		root = filepath.Dir(path)
	}
	if err := tui.Run(tui.Config{Root: root, Source: path, Stored: stored, Policy: policy, Environment: *environment, Variables: variables, AllowProtected: *allowProtected, TrustGit: *trust, Theme: *theme, HistoryEntries: responses.HistoryEntries(responses.ArchiveIn(responses.DataFolder())), Editable: editable, Notice: versioncheck.OwnNotice(currentVersion())}); err != nil {
		return complain(stderr, fmt.Errorf("tui: %w", err))
	}
	return exitPassed
}
