package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

var (
	negativeSeverities = map[string]int{"low": 1, "medium": 2, "high": 3}
	errFailOn          = errors.New("--fail-on takes low, medium, high or none")
)

func validFailOn(failOn string) bool {
	return failOn == "none" || negativeSeverities[failOn] != 0
}

func reachesSeverity(failOn, severity string) bool {
	return failOn != "none" && negativeSeverities[severity] >= negativeSeverities[failOn]
}

func probeCode(interrupted, reached bool, unsent int) int {
	code := exitPassed
	if interrupted || reached {
		code = exitFailed
	}
	if unsent > 0 {
		code = worse(code, exitUnsent)
	}
	return code
}

type negating struct {
	source         string
	allowProtected bool
	environment    string
	folder         string
	variables      map[string]string
	only           []string
	allowHosts     []string
	allowed        engine.HostRules
	rate           float64
	maxRequests    int
	failOn         string
	reporter       string
	network        *networkSettings
	notes          *unsentNotes
}

func parseNegating(arguments []string) (negating, error) {
	parsed := negating{variables: map[string]string{}, notes: &unsentNotes{}}
	flags := flag.NewFlagSet("negative", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&parsed.environment, "env", "", "")
	flags.BoolVar(&parsed.allowProtected, "allow-protected", false, "")
	flags.StringVar(&parsed.folder, "folder", "", "")
	variableFlags(flags, parsed.variables)
	flags.Var(repeated(&parsed.only, missingRequest), "only", "")
	flags.Var(repeated(&parsed.allowHosts, missingHost), "allow-host", "")
	flags.Float64Var(&parsed.rate, "rate", runner.DefaultNegativeRate, "")
	flags.IntVar(&parsed.maxRequests, "max-requests", runner.DefaultNegativeRequests, "")
	flags.StringVar(&parsed.failOn, "fail-on", "medium", "")
	flags.StringVar(&parsed.reporter, "reporter", report.FormatText, "")
	jsonFlag(flags, func(format string) { parsed.reporter = format })
	parsed.network = networkFlags(flags)
	var named workspaceFlag
	named.register(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err == nil {
		positional, err = named.join(positional)
	}
	if err != nil {
		return parsed, err
	}
	positional = inThisFolder(positional)
	if parsed.allowed, err = engine.ParseHostRules(parsed.allowHosts); err != nil {
		return parsed, fmt.Errorf("--allow-host %w", err)
	}
	switch {
	case len(positional) != 1:
		return parsed, errors.New("name exactly one workspace folder or export file" + hereHint)
	case parsed.reporter != report.FormatText && parsed.reporter != report.FormatJSON:
		return parsed, fmt.Errorf("unknown reporter %q; choose text or json", parsed.reporter)
	case !validFailOn(parsed.failOn):
		return parsed, errFailOn
	case parsed.rate <= 0 || parsed.maxRequests <= 0:
		return parsed, errors.New("--rate and --max-requests take a number above zero")
	}
	parsed.source = positional[0]
	return parsed, nil
}

func (n negating) permits(host string) bool {
	return permitsHost(n.allowed, host)
}

func permitsHost(allowed engine.HostRules, host string) bool {
	return loopback.IsHost(host) || allowed.Permits(host)
}

type negativeDocument struct {
	runner.NegativeReport
	FailOn string `json:"failOn"`
	Passed bool   `json:"passed"`
}

func (n negating) reaches(outcome runner.NegativeReport) bool {
	return slices.ContainsFunc(outcome.Findings, func(found runner.NegativeFinding) bool {
		return reachesSeverity(n.failOn, found.Severity)
	})
}

func (n negating) write(out io.Writer, outcome runner.NegativeReport, passed bool) error {
	if n.reporter == report.FormatJSON {
		encoder := json.NewEncoder(out)
		encoder.SetIndent("", "  ")
		return encoder.Encode(negativeDocument{NegativeReport: outcome, FailOn: n.failOn, Passed: passed})
	}
	for _, found := range outcome.Findings {
		if _, err := fmt.Fprintf(out, "%-6s %s %s  [%s] %s (status %d)\n", found.Severity, report.Printable(found.Method), report.Printable(found.Request), found.Rule, report.Printable(found.Message), found.Status); err != nil {
			return err
		}
	}
	_, err := fmt.Fprintf(out, "Sent %s for %s: %s. Failing on: %s.\n", plural(outcome.Sent, "request"), plural(outcome.Requests, "saved request"), plural(len(outcome.Findings), "finding"), n.failOn)
	if err == nil && outcome.Unsent > 0 {
		err = writeLines(out, n.notes.lines(outcome.Unsent))
	}
	if err == nil && outcome.Requests > 0 && outcome.Sent+outcome.Unsent == 0 {
		_, err = fmt.Fprintln(out, "No request had anything to alter, so nothing was sent.")
	}
	if err != nil || !outcome.Capped {
		return err
	}
	_, err = fmt.Fprintf(out, "Stopped at the --max-requests limit of %d.\n", n.maxRequests)
	return err
}

func negativeCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseNegating(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	stored, err := loader.Load(parsed.source)
	if err != nil {
		return complain(stderr, err)
	}
	network, err := parsed.network.network(stored)
	if err != nil {
		return complain(stderr, err)
	}
	session, err := runner.NewSession(runner.Options{Transport: runner.Transport{Network: network}, Access: runner.Access{Permit: parsed.permits}}.Policy())
	if err != nil {
		return complain(stderr, err)
	}
	session.AllowProtected(parsed.allowProtected)
	session.Keep(parsed.notes.keep)
	if err := session.Enter(stored, parsed.folder, parsed.environment, parsed.variables); err != nil {
		return complain(stderr, err)
	}
	session.Remember(parsed.variables)
	ctx, release := interruptContext()
	defer release()
	outcome, err := session.Negative(ctx, stored, runner.NegativeOptions{
		Folder: parsed.folder,
		Rate:   parsed.rate, MaxRequests: parsed.maxRequests, Only: parsed.only,
	}, nil)
	if err != nil && ctx.Err() == nil {
		return complain(stderr, err)
	}
	if outcome.Requests == 0 && ctx.Err() == nil {
		return complain(stderr, errors.New("no request to test: the collection has no HTTP request, or --only and --folder matched none"))
	}
	code := probeCode(ctx.Err() != nil, parsed.reaches(outcome), outcome.Unsent)
	if err := parsed.write(stdout, outcome, code == exitPassed); err != nil {
		return outputFailed(stderr, err, code)
	}
	return code
}
