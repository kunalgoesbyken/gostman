package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/scan"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type scanning struct {
	source    string
	reporter  string
	threshold scan.Threshold
	failOn    string
	options   scan.Options
}

type scanSummary struct {
	High   int `json:"high"`
	Medium int `json:"medium"`
}

type scanDocument struct {
	Scanned  scan.Counts    `json:"scanned"`
	Summary  scanSummary    `json:"summary"`
	FailOn   string         `json:"failOn"`
	Passed   bool           `json:"passed"`
	Findings []scan.Finding `json:"findings"`

	Truncated int `json:"truncated"`
}

func parseScanning(arguments []string) (scanning, error) {
	parsed := scanning{}
	flags := flag.NewFlagSet("scan", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&parsed.reporter, "reporter", report.FormatText, "")
	jsonFlag(flags, func(format string) { parsed.reporter = format })
	flags.StringVar(&parsed.failOn, "fail-on", "medium", "")
	flags.BoolVar(&parsed.options.SkipExamples, "skip-examples", false, "")
	var named workspaceFlag
	named.register(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err == nil {
		positional, err = named.join(positional)
	}
	if err != nil {
		return parsed, err
	}
	if positional = inThisFolder(positional); len(positional) != 1 {
		return parsed, errors.New("name exactly one workspace folder or export file to scan" + hereHint)
	}
	if parsed.reporter != report.FormatText && parsed.reporter != report.FormatJSON {
		return parsed, fmt.Errorf("unknown reporter %q; choose text or json", parsed.reporter)
	}
	parsed.threshold, err = scan.ParseThreshold(parsed.failOn)
	parsed.source = positional[0]
	return parsed, err
}

func loadScanTarget(path string) (workspace.Collection, error) {
	collection, err := loader.Load(path)
	if err == nil {
		return collection.Stored()
	}
	if info, statErr := os.Stat(path); statErr != nil || info.IsDir() {
		return workspace.Collection{}, err
	}
	return importedTarget(path)
}

func importedTarget(path string) (workspace.Collection, error) {
	files, err := importer.ReadPath(path, importer.DefaultMaxBytes)
	if err != nil {
		return workspace.Collection{}, err
	}
	config := importer.Config{OpenAPI: openapi.Options{Policy: engine.Policy{BlockPrivate: true}}, MaxBytes: importer.DefaultMaxBytes}
	result, err := importer.Import(context.Background(), files, importer.FormatAuto, importer.Options{}, config)
	if err != nil {
		return workspace.Collection{}, fmt.Errorf("%s is not a Gostman workspace or a Gostman or Postman export: %w", path, err)
	}
	return result.Collection()
}

func summarize(report scan.Report) scanSummary {
	return scanSummary{High: report.Count(scan.High), Medium: report.Count(scan.Medium)}
}

func writeScanJSON(out io.Writer, report scan.Report, parsed scanning) error {
	encoder := json.NewEncoder(out)
	encoder.SetIndent("", "  ")
	return encoder.Encode(scanDocument{
		Scanned:   report.Scanned,
		Summary:   summarize(report),
		FailOn:    parsed.failOn,
		Passed:    !report.Reaches(parsed.threshold),
		Findings:  report.Findings,
		Truncated: report.Truncated,
	})
}

func writeScanText(out io.Writer, outcome scan.Report, parsed scanning) error {
	for _, finding := range outcome.Findings {
		_, err := fmt.Fprintf(out, "%-6s %s  %s  %s  %s  fp:%s  %s\n",
			finding.Severity, report.Printable(finding.Location.Path), report.Printable(finding.Location.Field),
			finding.Rule, report.Printable(finding.Preview), finding.Fingerprint, report.Printable(finding.Reason))
		if err != nil {
			return err
		}
	}
	summary := summarize(outcome)
	_, err := fmt.Fprintf(out, "Scanned %s, %s and %s: %s (%d high, %d medium). Failing on: %s.\n",
		plural(outcome.Scanned.Requests, "request"), plural(outcome.Scanned.Folders, "folder"),
		plural(outcome.Scanned.Environments, "environment"), plural(len(outcome.Findings), "finding"),
		summary.High, summary.Medium, parsed.failOn)
	if err != nil || outcome.Truncated == 0 {
		return err
	}
	_, err = fmt.Fprintf(out, "%s too long to scan in full: only the first 1 MiB of each was checked.\n", plural(outcome.Truncated, "field"))
	return err
}

func (s scanning) write(out io.Writer, outcome scan.Report) error {
	if s.reporter == report.FormatJSON {
		return writeScanJSON(out, outcome, s)
	}
	return writeScanText(out, outcome, s)
}

func scanCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseScanning(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	collection, err := loadScanTarget(parsed.source)
	if err != nil {
		return complain(stderr, err)
	}
	report := scan.Scan(collection, parsed.options)
	code := exitPassed
	if report.Reaches(parsed.threshold) {
		code = exitFailed
	}
	if err := parsed.write(stdout, report); err != nil {
		return outputFailed(stderr, err, code)
	}
	return code
}
