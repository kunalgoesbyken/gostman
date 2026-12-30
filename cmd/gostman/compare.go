package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"text/tabwriter"

	"github.com/kunalgoesbyken/gostman/monitor"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

const compareLast = "last"

type compareFlags struct {
	source           string
	failOnRegression bool
	baseline         *monitor.Record
}

func (c *compareFlags) register(flags *flag.FlagSet) {
	flags.StringVar(&c.source, "compare", "", "")
	flags.BoolVar(&c.failOnRegression, "fail-on-regression", false, "")
}

func (c compareFlags) comparing() bool {
	return c.source != ""
}

func (c compareFlags) fromStore() bool {
	return c.source == compareLast
}

func (c compareFlags) validate(repeating bool) error {
	switch {
	case c.failOnRegression && !c.comparing():
		return errors.New("--fail-on-regression needs --compare last or --compare <report.json>")
	case c.comparing() && repeating:
		return errors.New("--compare does not apply to --every; gostman history shows how each request changed over the recorded runs")
	}
	return nil
}

func readBaseline(path string) (*monitor.Record, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("--compare: %w", err)
	}
	var saved runner.Report
	if err := json.Unmarshal(data, &saved); err != nil || saved.Version == 0 || len(saved.Results) == 0 {
		return nil, fmt.Errorf("--compare: %s is not a JSON report with results; write one with --reporter json:report.json", path)
	}
	record := monitor.Source{Kind: monitor.KindRun, Target: saved.Collection, ExitCode: reportCode(saved)}.Record(saved)
	return &record, nil
}

func (i invocation) previousRun(target string) (*monitor.Record, error) {
	switch {
	case !i.compare.comparing():
		return nil, nil
	case !i.compare.fromStore():
		return i.compare.baseline, nil
	}
	store, err := monitor.Open(i.path, i.monitor.keep)
	if err != nil {
		return nil, err
	}
	records, err := store.List(0)
	if err != nil {
		return nil, err
	}
	if matching := monitor.Targeting(records, target); len(matching) > 0 {
		return &matching[len(matching)-1], nil
	}
	return nil, nil
}

func oneLine(texts ...string) string {
	return strings.Join(strings.Fields(report.Printable(strings.Join(texts, ", "))), " ")
}

func describe(change monitor.Change) string {
	switch change.Kind {
	case monitor.ChangeAdded:
		return fmt.Sprintf("not in the previous run: %s, %s", change.Current.StatusLabel(), milliseconds(change.Current.DurationMs))
	case monitor.ChangeRemoved:
		return "not in this run"
	}
	var parts []string
	if change.Status {
		parts = append(parts, fmt.Sprintf("status %s -> %s", change.Previous.StatusLabel(), change.Current.StatusLabel()))
	}
	if change.Outcome {
		parts = append(parts, fmt.Sprintf("%s -> %s", change.Previous.State(), change.Current.State()))
	}
	if change.Duration != "" {
		parts = append(parts, fmt.Sprintf("%s -> %s (%s)", milliseconds(change.Previous.DurationMs), milliseconds(change.Current.DurationMs), change.Duration))
	}
	if len(change.NewFailures) > 0 {
		parts = append(parts, "now failing: "+oneLine(change.NewFailures...))
	}
	if len(change.Fixed) > 0 {
		parts = append(parts, "now passing: "+oneLine(change.Fixed...))
	}
	return strings.Join(parts, "; ")
}

func labelOf(change monitor.Change) string {
	if change.Regression {
		return "regression"
	}
	return change.Kind
}

func printComparison(out io.Writer, comparison monitor.Comparison) {
	fmt.Fprintf(out, "\nCompared with the previous run (%s)\n", comparison.PreviousStartedAt.Local().Format(timeLayout))
	switch {
	case comparison.TooLarge:
		fmt.Fprintln(out, "Not compared: a run this large is over the limit of the comparison.")
		return
	case comparison.ByName:
		fmt.Fprintln(out, "Requests are matched by name: one of the runs was saved without request ids.")
	}
	if comparison.Environment != comparison.PreviousEnvironment {
		fmt.Fprintf(out, "Environment changed: %q -> %q\n", comparison.PreviousEnvironment, comparison.Environment)
	}
	table := tabwriter.NewWriter(out, 0, 0, 2, ' ', 0)
	shown := comparison.Changes[:min(len(comparison.Changes), monitor.ListedChanges())]
	for _, change := range shown {
		fmt.Fprintf(table, "  %s\t%s\t%s\n", labelOf(change), oneLine(change.Name), describe(change))
	}
	table.Flush()
	if hidden := len(comparison.Changes) - len(shown); hidden > 0 {
		fmt.Fprintf(out, "  and %d more\n", hidden)
	}
	changed := comparison.Count(monitor.ChangeChanged)
	fmt.Fprintf(out, "%s, %d changed, %d added, %d removed, %d unchanged\n",
		report.Plural(comparison.Regressions(), "regression"), changed, comparison.Count(monitor.ChangeAdded), comparison.Count(monitor.ChangeRemoved), comparison.Unchanged)
}

func (i invocation) uncompared(code int, stderr io.Writer) int {
	if !i.compare.failOnRegression || code != exitPassed {
		return code
	}
	fmt.Fprintf(stderr, "%s: --fail-on-regression could not check this run\n", programName)
	return exitFailed
}

func (i invocation) compared(previous *monitor.Record, unread error, record monitor.Record, code int, stderr io.Writer) int {
	if !i.compare.comparing() {
		return code
	}
	if unread != nil {
		fmt.Fprintf(stderr, "\nNot compared: the previous run could not be read: %s\n", unread)
		return i.uncompared(code, stderr)
	}
	if previous == nil {
		fmt.Fprintln(stderr, "\nNo previous run to compare with.")
		return code
	}
	comparison := monitor.Compare(*previous, record)
	printComparison(stderr, comparison)
	if comparison.TooLarge {
		return i.uncompared(code, stderr)
	}
	regressions := comparison.Regressions()
	if i.compare.failOnRegression && regressions > 0 && code == exitPassed {
		fmt.Fprintf(stderr, "%s: %s against the previous run\n", programName, report.Plural(regressions, "regression"))
		return exitFailed
	}
	return code
}
