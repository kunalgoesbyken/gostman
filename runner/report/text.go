package report

import (
	"bytes"
	"fmt"
	"io"
	"strings"
	"time"
	"unicode"

	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	markPass = "PASS"
	markFail = "FAIL"
	markSkip = "SKIP"
	markFlow = "FLOW"

	logLevelError = "error"

	styleReset  = "\x1b[0m"
	styleRed    = "\x1b[31m"
	styleGreen  = "\x1b[32m"
	styleYellow = "\x1b[33m"
	styleDim    = "\x1b[2m"

	methodWidth  = 7
	kindWidth    = 7
	detailIndent = "      "
	nestedIndent = "            "
	flowIndent   = "    "
)

type Text struct {
	output   io.Writer
	colored  bool
	untested bool
}

func (t *Text) ListUncovered() *Text {
	t.untested = true
	return t
}

func NewText(output io.Writer, colored bool) *Text {
	return &Text{output: output, colored: colored}
}

func (t *Text) paint(style, text string) string {
	if !t.colored || text == "" {
		return text
	}
	return style + text + styleReset
}

func (t *Text) mark(result runner.Result) string {
	switch {
	case result.IsSkipped():
		return t.paint(styleYellow, markSkip)
	case result.Handled != "":
		return t.paint(styleYellow, markFail)
	case result.Failed:
		return t.paint(styleRed, markFail)
	default:
		return t.paint(styleGreen, markPass)
	}
}

func outcomeOf(result runner.Result) string {
	if result.IsSkipped() {
		return result.Skipped
	}
	parts := []string{result.Status, fmt.Sprintf("%d ms", result.DurationMs)}
	if result.StreamEnd != "" {
		parts = append(parts, "stream "+result.StreamEnd)
	}
	if total := len(result.Tests); total > 0 {
		parts = append(parts, fmt.Sprintf("%d/%d checks", result.PassedTests(), total))
	}
	if result.Tries > 1 {
		parts = append(parts, triesOf(result))
	}
	return strings.Join(parts, "  ")
}

func triesOf(result runner.Result) string {
	if result.Failed {
		return fmt.Sprintf("failed after %d attempts", result.Tries)
	}
	return fmt.Sprintf("passed on attempt %d", result.Tries)
}

func indented(text, indent string) string {
	lines := strings.Split(text, "\n")
	for index, line := range lines {
		if line != "" {
			lines[index] = indent + line
		}
	}
	return strings.Join(lines, "\n")
}

func (t *Text) printFailures(result runner.Result) {
	if result.Handled != "" {
		fmt.Fprintln(t.output, t.paint(styleYellow, indented(Printable(result.Handled), detailIndent)))
	}
	for _, problem := range []string{result.Error, result.Failure} {
		if problem != "" {
			fmt.Fprintln(t.output, t.paint(styleRed, indented(problem, detailIndent)))
		}
	}
	for _, check := range result.Tests {
		if check.Passed {
			continue
		}
		fmt.Fprintf(t.output, "%s%s  %s\n", detailIndent, t.paint(styleRed, markFail), check.Name)
		if check.Message != "" {
			fmt.Fprintln(t.output, t.paint(styleDim, indented(check.Message, nestedIndent)))
		}
	}
	if result.Response != "" {
		fmt.Fprintln(t.output, t.paint(styleDim, indented(responseLine(result), detailIndent)))
	}
}

func responseLine(result runner.Result) string {
	return "response: " + result.Response
}

func (t *Text) failedList(report runner.Report) string {
	var failures []runner.Result
	for _, result := range report.Results {
		if result.Failed && result.Handled == "" && !result.IsSkipped() {
			failures = append(failures, printableResult(result))
		}
	}
	if len(failures) == 0 {
		return ""
	}
	var list strings.Builder
	list.WriteString("\nFailed\n")
	for _, result := range failures[:min(len(failures), listedFailures)] {
		fmt.Fprintf(&list, "  %s  %s\n", t.paint(styleRed, result.Method), result.Where())
		for _, reason := range reasonsOf(result) {
			list.WriteString(indented(reason, detailIndent) + "\n")
		}
	}
	if hidden := len(failures) - listedFailures; hidden > 0 {
		fmt.Fprintf(&list, "  %s more above\n", plural(hidden, "failed request"))
	}
	return list.String()
}

func reasonsOf(result runner.Result) []string {
	var reasons []string
	if result.Error != "" {
		reasons = append(reasons, result.Error)
	} else if result.Status != "" {
		reasons = append(reasons, "returned "+result.Status)
	}
	if result.Failure != "" {
		reasons = append(reasons, result.Failure)
	}
	for _, check := range result.Tests {
		if !check.Passed {
			reasons = append(reasons, strings.TrimSpace(check.Name+": "+check.Message))
		}
	}
	return append(reasons, context(result)...)
}

func restatesError(result runner.Result, line runner.LogLine) bool {
	return line.Level == logLevelError && line.Text != "" && strings.Contains(result.Error, line.Text)
}

func (t *Text) printLogs(result runner.Result) {
	for _, line := range result.Logs {
		if restatesError(result, line) {
			continue
		}
		fmt.Fprintln(t.output, t.paint(styleDim, indented(line.Level+": "+line.Text, detailIndent)))
	}
}

func Printable(text string) string {
	return strings.Map(func(character rune) rune {
		if character == '\n' || character == '\t' || !unicode.IsControl(character) {
			return character
		}
		return -1
	}, text)
}

func printableResult(result runner.Result) runner.Result {
	result.Method, result.Name, result.Folder = Printable(result.Method), Printable(result.Name), Printable(result.Folder)
	result.Status, result.Skipped, result.Error = Printable(result.Status), Printable(result.Skipped), Printable(result.Error)
	result.Failure, result.ResolvedURL = Printable(result.Failure), Printable(result.ResolvedURL)
	result.Response, result.File = Printable(result.Response), Printable(result.File)
	tests := make([]runner.Check, len(result.Tests))
	for i, check := range result.Tests {
		check.Name, check.Message = Printable(check.Name), Printable(check.Message)
		tests[i] = check
	}
	logs := make([]runner.LogLine, len(result.Logs))
	for i, line := range result.Logs {
		line.Level, line.Text = Printable(line.Level), Printable(line.Text)
		logs[i] = line
	}
	result.Tests, result.Logs = tests, logs
	return result
}

type prefixedWriter struct {
	output  io.Writer
	prefix  string
	midLine bool
}

func (w *prefixedWriter) Write(content []byte) (int, error) {
	var buffer bytes.Buffer
	for _, character := range content {
		if !w.midLine {
			buffer.WriteString(w.prefix)
		}
		buffer.WriteByte(character)
		w.midLine = character != '\n'
	}
	if _, err := w.output.Write(buffer.Bytes()); err != nil {
		return 0, err
	}
	return len(content), nil
}

func (t *Text) nest(depth int) func() {
	if depth == 0 {
		return func() {}
	}
	output := t.output
	t.output = &prefixedWriter{output: output, prefix: strings.Repeat(flowIndent, depth)}
	return func() { t.output = output }
}

func (t *Text) Request(received runner.Result) {
	defer t.nest(received.Depth)()
	result := printableResult(received)
	fmt.Fprintf(t.output, "%s  %-*s  %s  %s\n", t.mark(result), methodWidth, result.Method, result.ReportName(), t.paint(styleDim, outcomeOf(result)))
	if result.ResolvedURL != "" {
		fmt.Fprintln(t.output, t.paint(styleDim, detailIndent+result.ResolvedURL))
	}
	t.printLogs(result)
	t.printFailures(result)
}

func (t *Text) Step(event runner.FlowEvent) {
	defer t.nest(event.Depth)()
	style := styleDim
	if event.Status == runner.FlowFailed {
		style = styleRed
	}
	fmt.Fprintf(t.output, "%s  %-*s  %s  %s\n", t.paint(style, markFlow), kindWidth, Printable(event.Kind), Printable(event.Title), t.paint(styleDim, Printable(event.Summary)))
	for _, check := range event.Checks {
		if !check.Passed {
			fmt.Fprintln(t.output, t.paint(styleDim, indented(Printable(check.Name+": "+check.Message), detailIndent)))
		}
	}
}

func counts(entries ...string) string {
	var kept []string
	for _, entry := range entries {
		if entry != "" {
			kept = append(kept, entry)
		}
	}
	return strings.Join(kept, ", ")
}

func counted(count int, label string) string {
	if count == 0 {
		return ""
	}
	return fmt.Sprintf("%d %s", count, label)
}

func (t *Text) Finish(report runner.Report) error {
	summary := report.Summary
	requests := counts(
		fmt.Sprintf("%d passed", summary.Passed),
		t.paint(styleRed, counted(summary.Failed, "failed")),
		t.paint(styleYellow, counted(summary.Handled, "failed and handled by the flow")),
		counted(summary.Skipped, "skipped"),
		counted(summary.NotRun, "not run"),
	)
	tests := counts(
		fmt.Sprintf("%d passed", summary.Tests-summary.FailedTests),
		t.paint(styleRed, counted(summary.FailedTests, "failed")),
	)
	duration := (time.Duration(report.DurationMs) * time.Millisecond).String()
	_, err := fmt.Fprintf(t.output, "%s\n%sRequests  %s\nChecks    %s\n%s%s%s%s%sDuration  %s\n", t.failedList(report), t.flowLine(report), requests, tests, t.warningsLine(summary), t.retriesLine(summary), t.contractLine(report), t.coverageLines(report), t.environmentLine(report), duration)
	return err
}

func (t *Text) environmentLine(report runner.Report) string {
	if report.Environment == "" {
		return ""
	}
	return fmt.Sprintf("Env       %s\n", Printable(report.Environment))
}

func (t *Text) retriesLine(summary runner.Summary) string {
	if summary.Retried == 0 {
		return ""
	}
	return fmt.Sprintf("Retries   %s passed after a retry\n", plural(summary.Retried, "request"))
}

func (t *Text) warningsLine(summary runner.Summary) string {
	line := UncheckedSummary(summary)
	if line == "" {
		return ""
	}
	return fmt.Sprintf("%s %s\n", t.paint(styleYellow, "Warnings "), line)
}

func UncheckedSummary(summary runner.Summary) string {
	var found []string
	if summary.NoChecks > 0 {
		noted := plural(summary.NoChecks, "request") + " had no checks"
		if summary.BadStatus > 0 {
			noted += fmt.Sprintf(" (%d got a 4xx or 5xx)", summary.BadStatus)
		}
		found = append(found, noted)
	}
	if summary.Undefined > 0 {
		found = append(found, plural(summary.Undefined, "request")+" used an undefined variable")
	}
	if summary.Requests == 0 {
		found = append(found, "no request ran")
	}
	return strings.Join(found, ", ")
}

func (t *Text) flowLine(report runner.Report) string {
	if report.Flow == nil {
		return ""
	}
	outcome := t.paint(styleGreen, report.Flow.Outcome)
	if report.Flow.Outcome != runner.FlowPassed {
		outcome = t.paint(styleRed, report.Flow.Outcome)
	}
	return fmt.Sprintf("Flow      %s %s: %s\n%s", Printable(report.Flow.Name), outcome, Printable(report.Flow.Message), metricsLine(report.Flow.Metrics))
}

func metricsLine(metrics *runner.FlowMetrics) string {
	if metrics == nil {
		return ""
	}
	return fmt.Sprintf("Metrics   %s, %s, %s sent, %s received\n", plural(metrics.Sends, "request"), spoken(metrics.TotalMs), sized(metrics.BytesSent), sized(metrics.BytesReceived))
}

func plural(count int, noun string) string {
	if count == 1 {
		return fmt.Sprintf("%d %s", count, noun)
	}
	return fmt.Sprintf("%d %ss", count, noun)
}

func spoken(milliseconds int64) string {
	if milliseconds < 1000 {
		return fmt.Sprintf("%d ms", milliseconds)
	}
	return fmt.Sprintf("%.1f s", float64(milliseconds)/1000)
}

func sized(bytes int64) string {
	switch {
	case bytes < 1<<10:
		return fmt.Sprintf("%d B", bytes)
	case bytes < 1<<20:
		return fmt.Sprintf("%.1f KB", float64(bytes)/(1<<10))
	default:
		return fmt.Sprintf("%.2f MB", float64(bytes)/(1<<20))
	}
}

func (t *Text) contractLine(report runner.Report) string {
	total, failed := 0, 0
	for _, result := range report.Results {
		for _, check := range result.Tests {
			if check.Kind != runner.ContractKind {
				continue
			}
			total++
			if !check.Passed {
				failed++
			}
		}
	}
	if total == 0 {
		return ""
	}
	return fmt.Sprintf("Contract  %s\n", counts(fmt.Sprintf("%d passed", total-failed), t.paint(styleRed, counted(failed, "failed"))))
}

func (t *Text) coverageLines(report runner.Report) string {
	coverage := report.Coverage
	if coverage == nil {
		return ""
	}
	var lines strings.Builder
	fmt.Fprintf(&lines, "Coverage  %s\n", coverageSummary(*coverage))
	if !t.untested {
		return lines.String()
	}
	for _, item := range coverage.Items {
		lines.WriteString(t.uncoveredLine(item))
	}
	return lines.String()
}

func coverageSummary(coverage runner.Coverage) string {
	return fmt.Sprintf("%d of %d operations (%.1f%%), %d of %d documented responses (%.1f%%)",
		coverage.Operations.Covered, coverage.Operations.Total, coverage.Operations.Percent,
		coverage.Responses.Covered, coverage.Responses.Total, coverage.Responses.Percent)
}

func (t *Text) uncoveredLine(item runner.CoverageOperation) string {
	if !item.Covered {
		return fmt.Sprintf("          %s %s  %s\n", t.paint(styleRed, "not called"), Printable(item.Method), Printable(item.Path))
	}
	var missing []string
	for _, response := range item.Responses {
		if !response.Covered {
			missing = append(missing, Printable(response.Code))
		}
	}
	if len(missing) == 0 {
		return ""
	}
	return fmt.Sprintf("          %s %s  %s: %s\n", t.paint(styleDim, "no response"), Printable(item.Method), Printable(item.Path), strings.Join(missing, ", "))
}
