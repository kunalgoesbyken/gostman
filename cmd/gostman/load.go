package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"
	"time"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/loadtest"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

const (
	progressEvery     = 4
	adHocArguments    = 2
	workspaceArgument = 1
)

type loading struct {
	requestFlags
	workspace  string
	request    string
	reporter   string
	duration   time.Duration
	ramp       time.Duration
	maxP95     time.Duration
	maxErrors  string
	stages     string
	thresholds []string
	config     loadtest.Config
	given      map[string]bool
	positional []string
}

func parseLoading(arguments []string) (loading, error) {
	parsed := loading{}
	flags := flag.NewFlagSet("load", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	parsed.register(flags)
	flags.StringVar(&parsed.request, "request", "", "")
	flags.StringVar(&parsed.workspace, "workspace", "", "")
	flags.IntVar(&parsed.config.Concurrency, "concurrency", loadtest.DefaultConcurrency, "")
	timeValue(flags, "duration", &parsed.duration, time.Second)
	flags.IntVar(&parsed.config.Requests, "requests", 0, "")
	flags.IntVar(&parsed.config.RatePerSecond, "rps", 0, "")
	timeValue(flags, "ramp", &parsed.ramp, time.Second)
	flags.IntVar(&parsed.config.FailureStatus, "fail-status", loadtest.DefaultFailureFrom, "")
	flags.StringVar(&parsed.reporter, "reporter", report.FormatText, "")
	jsonFlag(flags, func(format string) { parsed.reporter = format })
	timeValue(flags, "max-p95", &parsed.maxP95, time.Millisecond)
	flags.StringVar(&parsed.maxErrors, "max-error-rate", "", "")
	flags.StringVar(&parsed.stages, "stages", "", "")
	flags.Var(repeated(&parsed.thresholds, "give a value"), "threshold", "")

	positional, err := parseInterspersed(flags, arguments)
	if err != nil {
		return parsed, err
	}
	parsed.positional = positional
	parsed.given = map[string]bool{}
	flags.Visit(func(set *flag.Flag) { parsed.given[set.Name] = true })

	if parsed.workspace != "" {
		switch len(parsed.positional) {
		case 0:
			parsed.positional = []string{parsed.workspace}
		case adHocArguments:
			return parsed, errors.New("--workspace names a workspace folder; do not also give a method and a url")
		default:
			return parsed, errors.New("name the workspace once, either first or with --workspace")
		}
	}
	if parsed.request != "" {
		parsed.positional = inThisFolder(parsed.positional)
	}

	return parsed, parsed.validate()
}

func (l *loading) validate() error {
	if err := l.checkTarget(); err != nil {
		return err
	}
	if l.reporter != report.FormatText && l.reporter != report.FormatJSON {
		return fmt.Errorf("unknown reporter %q; choose %s or %s", l.reporter, report.FormatText, report.FormatJSON)
	}
	if err := l.finish(); err != nil {
		return err
	}
	if err := l.applyStages(); err != nil {
		return err
	}
	l.config.DurationMs = int(l.duration / time.Millisecond)
	l.config.Thresholds = l.allThresholds()
	l.config.RampMs = int(l.ramp / time.Millisecond)
	return l.config.Normalized().Validate()
}

func (l *loading) applyStages() error {
	if l.stages == "" {
		return nil
	}
	for _, name := range []string{"concurrency", "duration", "ramp"} {
		if l.given[name] {
			return fmt.Errorf("--stages sets the workers and the duration; do not combine it with --%s", name)
		}
	}
	l.config.Stages = l.stages
	return nil
}

func (l *loading) checkTarget() error {
	switch {
	case len(l.positional) == adHocArguments && l.request != "":
		return errors.New("--request names a saved request; do not also give a method and a url")
	case len(l.positional) == adHocArguments:
		return nil
	case len(l.positional) == workspaceArgument && l.request == "":
		return errors.New("name the saved request with --request, or give a method and a url")
	case len(l.positional) == workspaceArgument && l.describesRequest():
		return errors.New("--header and --data belong to a request given as a method and a url")
	case len(l.positional) != workspaceArgument:
		return errors.New("give a workspace folder or export file with --request, or a method and a url" + hereHint)
	}
	return nil
}

func (l loading) allThresholds() []string {
	all := slices.Clone(l.thresholds)
	if l.maxP95 > 0 {
		all = append(all, "p95<="+l.maxP95.String())
	}
	if l.maxErrors != "" {
		all = append(all, "errors<="+l.maxErrors)
	}
	return all
}

func (l loading) isAdHoc() bool {
	return len(l.positional) == adHocArguments
}

func (l loading) fileRoot() string {
	if l.isAdHoc() {
		return currentFolder
	}
	return l.positional[0]
}

func (l loading) collection() (runner.Collection, error) {
	if l.isAdHoc() {
		return runner.Collection{}, nil
	}
	return loader.Load(l.positional[0])
}

func (l loading) target(client *agent.Client, stored runner.Collection) (runner.Listed, error) {
	if !l.isAdHoc() {
		return client.Find(stored, l.request)
	}
	return l.compose(client, l.positional[0], l.positional[1])
}

func (l loading) progress(stderr io.Writer) func(loadtest.Snapshot) {
	if l.reporter != report.FormatText {
		return nil
	}
	var seen int
	return func(snapshot loadtest.Snapshot) {
		seen++
		if seen%progressEvery == 0 {
			loadtest.WriteProgress(stderr, snapshot)
		}
	}
}

func printLoad(stdout io.Writer, reporter string, outcome loadtest.Report) error {
	if reporter == report.FormatText {
		return loadtest.WriteText(stdout, outcome)
	}
	return writeJSON(stdout, outcome)
}

func (loading) verdict(stderr io.Writer, outcome loadtest.Report, interrupted bool) int {
	breaches := loadtest.FailedChecks(outcome.Checks)
	for _, breach := range breaches {
		fmt.Fprintf(stderr, "%s: threshold breached: %s\n", programName, breach.Describe())
	}
	if outcome.NothingSucceeded() {
		fmt.Fprintf(stderr, "%s: no request succeeded; the report shows sample errors\n", programName)
	}
	if len(breaches) > 0 || interrupted || outcome.NothingSucceeded() {
		return exitFailed
	}
	return exitPassed
}

func (l loading) execute(stdout, stderr io.Writer) int {
	stored, err := l.collection()
	if err != nil {
		return complain(stderr, err)
	}
	client, err := l.open(stored, l.fileRoot())
	if err != nil {
		return complain(stderr, err)
	}
	target, err := l.target(client, stored)
	if err != nil {
		return complain(stderr, err)
	}

	fmt.Fprintf(stderr, "note: %s\n", loadtest.OwnershipNotice)
	ctx, release := interruptContext()
	defer release()

	outcome, err := client.LoadTest(ctx, l.adjusted(target), l.config, l.progress(stderr))
	if err != nil {
		return complain(stderr, errors.New(client.Text(err.Error())))
	}
	code := l.verdict(stderr, outcome, ctx.Err() != nil)
	if err := printLoad(stdout, l.reporter, outcome); err != nil {
		return outputFailed(stderr, err, code)
	}
	return code
}

func loadCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseLoading(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	return parsed.execute(stdout, stderr)
}
