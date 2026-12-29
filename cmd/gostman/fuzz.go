package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/fuzz"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

type fuzzing struct {
	spec         string
	baseURL      string
	variables    map[string]string
	only         []string
	allowHosts   []string
	allowed      engine.HostRules
	seed         int64
	perOperation int
	rate         float64
	maxRequests  int
	timeout      time.Duration
	failOn       string
	reporter     string
	network      *networkSettings
	notes        *unsentNotes
}

func parseFuzzing(arguments []string) (fuzzing, error) {
	parsed := fuzzing{variables: map[string]string{}, notes: &unsentNotes{}}
	flags := flag.NewFlagSet("fuzz", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&parsed.baseURL, "base-url", "", "")
	variableFlags(flags, parsed.variables)
	flags.Var(repeated(&parsed.only, missingRequest), "only", "")
	flags.Var(repeated(&parsed.allowHosts, missingHost), "allow-host", "")
	flags.Int64Var(&parsed.seed, "seed", 1, "")
	flags.IntVar(&parsed.perOperation, "per-operation", fuzz.DefaultPerOperation, "")
	flags.Float64Var(&parsed.rate, "rate", fuzz.DefaultRate, "")
	flags.IntVar(&parsed.maxRequests, "max", fuzz.DefaultRequests, "")
	parsed.timeout = fuzz.DefaultTimeout
	timeValue(flags, "timeout", &parsed.timeout, time.Second)
	flags.StringVar(&parsed.failOn, "fail-on", "medium", "")
	flags.StringVar(&parsed.reporter, "reporter", report.FormatText, "")
	jsonFlag(flags, func(format string) { parsed.reporter = format })
	parsed.network = networkFlags(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err != nil {
		return parsed, err
	}
	if parsed.allowed, err = engine.ParseHostRules(parsed.allowHosts); err != nil {
		return parsed, fmt.Errorf("--allow-host %w", err)
	}
	switch {
	case len(positional) != 1:
		return parsed, errors.New("name exactly one OpenAPI or Swagger document")
	case parsed.reporter != report.FormatText && parsed.reporter != report.FormatJSON:
		return parsed, fmt.Errorf("unknown reporter %q; choose text or json", parsed.reporter)
	case !validFailOn(parsed.failOn):
		return parsed, errFailOn
	case parsed.rate <= 0 || parsed.maxRequests <= 0 || parsed.perOperation <= 0 || parsed.timeout <= 0:
		return parsed, errors.New("--rate, --max, --per-operation and --timeout take a value above zero")
	}
	parsed.spec = positional[0]
	return parsed, nil
}

func (f fuzzing) permits(host string) bool {
	return permitsHost(f.allowed, host)
}

func (f fuzzing) selected(targets openapi.Targets) openapi.Targets {
	if len(f.only) == 0 {
		return targets
	}
	targets.Operations = slices.DeleteFunc(slices.Clone(targets.Operations), func(target openapi.Target) bool {
		return !slices.Contains(f.only, target.Key)
	})
	return targets
}

func (f fuzzing) guard() *redact.Redactor {
	guard := redact.New()
	for name, value := range f.variables {
		guard.Learn(name, value)
	}
	return guard
}

type fuzzDocument struct {
	fuzz.Report
	Seed   int64  `json:"seed"`
	FailOn string `json:"failOn"`
	Passed bool   `json:"passed"`
}

func (f fuzzing) reaches(outcome fuzz.Report) bool {
	return slices.ContainsFunc(outcome.Findings, func(found fuzz.Finding) bool {
		return reachesSeverity(f.failOn, found.Severity)
	})
}

func (f fuzzing) write(out io.Writer, outcome fuzz.Report, passed bool) error {
	if f.reporter == report.FormatJSON {
		encoder := json.NewEncoder(out)
		encoder.SetIndent("", "  ")
		return encoder.Encode(fuzzDocument{Report: outcome, Seed: f.seed, FailOn: f.failOn, Passed: passed})
	}
	for _, found := range outcome.Findings {
		if _, err := fmt.Fprintf(out, "%-6s %s  %s [%s] %s (status %d)\n", found.Severity, report.Printable(found.Operation), report.Printable(found.Input), found.Rule, report.Printable(found.Message), found.Status); err != nil {
			return err
		}
	}
	_, err := fmt.Fprintf(out, "Sent %s for %s with seed %d: %s. Failing on: %s.\n", plural(outcome.Sent, "request"), plural(outcome.Operations, "operation"), f.seed, plural(len(outcome.Findings), "finding"), f.failOn)
	if err == nil && outcome.Unsent > 0 {
		err = writeLines(out, f.notes.lines(outcome.Unsent))
	}
	if err != nil || !outcome.Capped {
		return err
	}
	_, err = fmt.Fprintf(out, "Stopped at the --max limit of %d.\n", f.maxRequests)
	return err
}

func fuzzCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseFuzzing(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	network, err := parsed.network.network(runner.Collection{})
	if err != nil {
		return complain(stderr, err)
	}
	document, err := openapi.Load(context.Background(), specSourceOf(parsed.spec), specFileOptions(engine.Policy{Network: network}))
	if err != nil {
		return complain(stderr, err)
	}
	if parsed.baseURL == "" {
		parsed.baseURL = document.BaseURL()
	}
	if parsed.baseURL == "" {
		return misuse(stderr, "the document names no server; give --base-url")
	}
	session, err := runner.NewSession(runner.Options{Transport: runner.Transport{Network: network}, Access: runner.Access{Permit: parsed.permits}}.Policy())
	if err != nil {
		return complain(stderr, err)
	}
	if err := session.Enter(runner.Collection{}, "", "", parsed.variables); err != nil {
		return complain(stderr, err)
	}
	session.Keep(parsed.notes.keep)
	session.Remember(parsed.variables)
	session.Remember(map[string]string{openapi.BaseURLVariable: parsed.baseURL})
	contract := document.Contract()
	session.UseContract(&contract)
	targets := parsed.selected(document.Targets())
	if len(targets.Operations) == 0 {
		return complain(stderr, errors.New("no operation to fuzz: the document has none, or --only matched none"))
	}
	cases := fuzz.Cases(targets, parsed.seed, parsed.perOperation)
	ctx, release := interruptContext()
	defer release()
	outcome, err := fuzz.Run(ctx, session, cases, fuzz.Options{Rate: parsed.rate, MaxRequests: parsed.maxRequests, Timeout: parsed.timeout}, nil)
	if err != nil && ctx.Err() == nil {
		return complain(stderr, err)
	}
	guard := parsed.guard()
	for index := range outcome.Findings {
		outcome.Findings[index].Message = guard.Text(outcome.Findings[index].Message)
	}
	code := probeCode(ctx.Err() != nil, parsed.reaches(outcome), outcome.Unsent)
	if err := parsed.write(stdout, outcome, code == exitPassed); err != nil {
		return outputFailed(stderr, err, code)
	}
	return code
}
