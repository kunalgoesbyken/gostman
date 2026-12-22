package runner

import (
	"fmt"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
)

const ReportVersion = 1

type Check struct {
	Name    string `json:"name"`
	Passed  bool   `json:"passed"`
	Message string `json:"message"`
	Kind    string `json:"kind,omitempty"`
}

type LogLine struct {
	Level string `json:"level"`
	Text  string `json:"text"`
	At    int64  `json:"at"`
}

type Result struct {
	ID          string                `json:"id"`
	Name        string                `json:"name" redact:"plain"`
	Folder      string                `json:"folder" redact:"plain"`
	Method      string                `json:"method"`
	URL         string                `json:"url"`
	ResolvedURL string                `json:"resolvedUrl,omitempty"`
	Skipped     string                `json:"skipped"`
	Status      string                `json:"status"`
	StatusCode  int                   `json:"statusCode"`
	Protocol    string                `json:"protocol"`
	StreamEnd   string                `json:"streamEnd,omitempty"`
	Proxy       *engine.ProxyDecision `json:"proxy,omitempty"`
	DurationMs  int64                 `json:"durationMs"`
	Error       string                `json:"error"`
	Failure     string                `json:"failure,omitempty"`
	Response    string                `json:"response,omitempty"`
	File        string                `json:"file,omitempty" redact:"plain"`
	Unresolved  []string              `json:"unresolved,omitempty"`
	Secret      []string              `json:"secretWithoutValue,omitempty"`
	Tries       int                   `json:"tries,omitempty"`
	Withheld    []string              `json:"withheld,omitempty"`
	Failed      bool                  `json:"failed"`
	Tests       []Check               `json:"tests"`
	Logs        []LogLine             `json:"logs"`
	Visual      string                `json:"visualization,omitempty"`
	Iteration   int                   `json:"iteration,omitempty"`
	Label       string                `json:"label,omitempty"`
	Step        string                `json:"step,omitempty"`
	Attempt     int                   `json:"attempt,omitempty"`
	Attempts    int                   `json:"attempts,omitempty"`
	Handled     string                `json:"handled,omitempty"`
	InFlow      string                `json:"inFlow,omitempty"`
	Depth       int                   `json:"depth,omitempty"`
	Exchange    *Capture              `json:"exchange,omitempty"`
	Operation   string                `json:"operation,omitempty"`
	Snapshots   []SnapshotUpdate      `json:"-"`
	flow        flow
}

type Summary struct {
	Requests    int `json:"requests"`
	Passed      int `json:"passed"`
	Failed      int `json:"failed"`
	Skipped     int `json:"skipped"`
	Handled     int `json:"handled,omitempty"`
	NotRun      int `json:"notRun"`
	Tests       int `json:"tests"`
	FailedTests int `json:"failedTests"`
	NoChecks    int `json:"noChecks,omitempty"`
	BadStatus   int `json:"badStatusNoChecks,omitempty"`
	Undefined   int `json:"undefined,omitempty"`
	Retried     int `json:"retried,omitempty"`
}

type Report struct {
	Version     int         `json:"version"`
	Collection  string      `json:"collection"`
	Environment string      `json:"environment"`
	StartedAt   time.Time   `json:"startedAt"`
	DurationMs  int64       `json:"durationMs"`
	Iterations  int         `json:"iterations,omitempty"`
	Parallel    int         `json:"parallel,omitempty"`
	Flow        *FlowReport `json:"flow,omitempty"`
	Coverage    *Coverage   `json:"coverage,omitempty"`
	Summary     Summary     `json:"summary"`
	Results     []Result    `json:"results"`
}

func (r Result) QualifiedName() string {
	name := Listed{Folder: r.Folder, Request: Request{Name: r.Name}}.QualifiedName()
	if r.Iteration > 0 {
		return name + r.iterationTag()
	}
	if r.Attempts > 1 {
		return name + r.attemptTag()
	}
	return name
}

func (r Result) ReportName() string {
	name := Listed{Folder: r.Folder, Request: Request{Name: r.Name}}.QualifiedName()
	if r.Iteration > 0 {
		name += r.iterationTag()
	}
	if r.Attempts > 1 {
		name += r.attemptTag()
	}
	return name
}

func (r Result) iterationTag() string {
	if r.Label != "" {
		return fmt.Sprintf(" [iteration %d: %s]", r.Iteration, r.Label)
	}
	return fmt.Sprintf(" [iteration %d]", r.Iteration)
}

func (r Result) attemptTag() string {
	return fmt.Sprintf(" [attempt %d of %d]", r.Attempt, r.Attempts)
}

func (r Result) IsSkipped() bool {
	return r.Skipped != ""
}

func (r Result) PassedTests() int {
	passed := 0
	for _, check := range r.Tests {
		if check.Passed {
			passed++
		}
	}
	return passed
}

type planSlot struct {
	id        string
	folder    string
	name      string
	iteration int
}

func reached(results []Result) int {
	slots := map[planSlot]bool{}
	for _, result := range results {
		slots[planSlot{result.ID, result.Folder, result.Name, result.Iteration}] = true
	}
	return len(slots)
}

func summarize(results []Result, planned int) Summary {
	summary := Summary{Requests: planned, NotRun: max(planned-reached(results), 0)}
	seen := map[requestKey]bool{}
	for _, result := range results {
		summary.audit(result, seen)
		summary.Tests += len(result.Tests)
		summary.FailedTests += len(result.Tests) - result.PassedTests()
		switch {
		case result.IsSkipped():
			summary.Skipped++
		case result.Handled != "":
			summary.Handled++
		case result.Failed:
			summary.Failed++
		default:
			summary.Passed++
		}
	}
	return summary
}

func (r Report) HasFailed() bool {
	if r.Flow != nil {
		return r.Flow.Outcome != FlowPassed
	}
	return r.Summary.Failed > 0
}
