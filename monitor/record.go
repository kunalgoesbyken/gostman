package monitor

import (
	"net/url"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	RecordVersion = 1
	KindRun       = "run"
	KindFlow      = "flow"
	passedCode    = 0
	maxText       = 300
	edgeSymbols   = "\"'()<>,;"
)

type FailedCheck struct {
	Name    string `json:"name"`
	Message string `json:"message,omitempty"`
}

type Entry struct {
	ID         string        `json:"id,omitempty"`
	Iteration  int           `json:"iteration,omitempty"`
	Name       string        `json:"name"`
	Method     string        `json:"method,omitempty"`
	Status     string        `json:"status,omitempty"`
	StatusCode int           `json:"statusCode,omitempty"`
	DurationMs int64         `json:"durationMs"`
	Skipped    bool          `json:"skipped,omitempty"`
	Failed     bool          `json:"failed,omitempty"`
	Handled    bool          `json:"handled,omitempty"`
	Error      string        `json:"error,omitempty"`
	Checks     int           `json:"checks,omitempty"`
	Failures   []FailedCheck `json:"failedChecks,omitempty"`
}

type Record struct {
	Version     int            `json:"version"`
	ID          string         `json:"id"`
	Monitor     string         `json:"monitor,omitempty"`
	StartedAt   time.Time      `json:"startedAt"`
	Kind        string         `json:"kind"`
	Target      string         `json:"target"`
	Environment string         `json:"environment,omitempty"`
	DurationMs  int64          `json:"durationMs"`
	Passed      bool           `json:"passed"`
	ExitCode    int            `json:"exitCode"`
	Outcome     string         `json:"outcome,omitempty"`
	Error       string         `json:"error,omitempty"`
	Summary     runner.Summary `json:"summary"`
	Requests    []Entry        `json:"requests"`
}

type Source struct {
	Kind     string
	Target   string
	ExitCode int
	Scrub    func(string) string
}

func IDFor(at time.Time) string {
	return at.UTC().Format("20060102T150405.000Z")
}

func clip(text string) string {
	if len(text) <= maxText {
		return text
	}
	cut := maxText
	for cut > 0 && text[cut]&0xC0 == 0x80 {
		cut--
	}
	return text[:cut] + "..."
}

func plainAddress(piece string) (string, string, bool) {
	core := strings.Trim(piece, edgeSymbols)
	address, err := url.Parse(core)
	if err != nil || address.Host == "" || (address.Scheme != "http" && address.Scheme != "https") {
		return "", "", false
	}
	address.RawQuery, address.Fragment, address.User, address.ForceQuery = "", "", nil, false
	return core, address.String(), true
}

func withoutAddressDetails(text string) string {
	var swaps []string
	for _, piece := range strings.Fields(text) {
		if core, plain, ok := plainAddress(piece); ok && core != plain {
			swaps = append(swaps, core, plain)
		}
	}
	return strings.NewReplacer(swaps...).Replace(text)
}

func (s Source) clean(text string) string {
	text = strings.TrimSpace(withoutAddressDetails(text))
	if s.Scrub != nil {
		text = s.Scrub(text)
	}
	return clip(text)
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if value != "" {
			return value
		}
	}
	return ""
}

func (s Source) entry(result runner.Result) Entry {
	entry := Entry{
		ID:         result.ID,
		Iteration:  result.Iteration,
		Name:       s.clean(result.QualifiedName()),
		Method:     result.Method,
		Status:     result.Status,
		StatusCode: result.StatusCode,
		DurationMs: result.DurationMs,
		Skipped:    result.IsSkipped(),
		Handled:    result.Handled != "",
		Failed:     result.Failed && result.Handled == "",
		Checks:     len(result.Tests),
	}
	if result.Failed {
		entry.Error = s.clean(firstNonEmpty(result.Failure, result.Error))
	}
	for _, check := range result.Tests {
		if !check.Passed {
			entry.Failures = append(entry.Failures, FailedCheck{Name: s.clean(check.Name), Message: s.clean(check.Message)})
		}
	}
	return entry
}

func (s Source) passed() bool {
	return s.ExitCode == passedCode
}

func (s Source) Failed(startedAt time.Time, err error) Record {
	return Record{
		Version:    RecordVersion,
		ID:         IDFor(startedAt),
		StartedAt:  startedAt.UTC(),
		Kind:       s.Kind,
		Target:     s.Target,
		DurationMs: time.Since(startedAt).Milliseconds(),
		Passed:     s.passed(),
		ExitCode:   s.ExitCode,
		Error:      s.clean(strings.Join(strings.Fields(err.Error()), " ")),
		Requests:   []Entry{},
	}
}

func (s Source) Record(report runner.Report) Record {
	record := Record{
		Version:     RecordVersion,
		ID:          IDFor(report.StartedAt),
		StartedAt:   report.StartedAt.UTC(),
		Kind:        s.Kind,
		Target:      s.Target,
		Environment: report.Environment,
		DurationMs:  report.DurationMs,
		Passed:      s.passed(),
		ExitCode:    s.ExitCode,
		Summary:     report.Summary,
		Requests:    make([]Entry, 0, len(report.Results)),
	}
	if report.Flow != nil {
		record.Outcome = report.Flow.Outcome
	}
	for _, result := range report.Results {
		record.Requests = append(record.Requests, s.entry(result))
	}
	return record
}
