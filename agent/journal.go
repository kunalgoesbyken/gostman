package agent

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	keptCalls    = 200
	defaultCalls = 20
	highestCalls = 100
)

type journal struct {
	mu    sync.Mutex
	calls []historyCall
}

type historyArguments struct {
	Request string `json:"request"`
	Limit   int    `json:"limit"`
}

type historyCall struct {
	At         time.Time `json:"at"`
	ID         string    `json:"id,omitempty"`
	Request    string    `json:"request,omitempty" redact:"plain"`
	Method     string    `json:"method"`
	URL        string    `json:"url"`
	Status     string    `json:"status"`
	StatusCode int       `json:"statusCode"`
	DurationMs int64     `json:"durationMs"`
	Failed     bool      `json:"failed"`
	Error      string    `json:"error,omitempty"`
}

type historyReport struct {
	Calls   []historyCall `json:"calls"`
	Matched int           `json:"matched"`
	Kept    int           `json:"kept"`
}

func (j *journal) add(call historyCall) {
	j.mu.Lock()
	defer j.mu.Unlock()
	j.calls = append(j.calls, call)
	if len(j.calls) > keptCalls {
		j.calls = j.calls[len(j.calls)-keptCalls:]
	}
}

func (j *journal) recent(id string, limit int) historyReport {
	j.mu.Lock()
	defer j.mu.Unlock()
	report := historyReport{Calls: []historyCall{}, Kept: len(j.calls)}
	for index := len(j.calls) - 1; index >= 0; index-- {
		call := j.calls[index]
		if id != "" && call.ID != id {
			continue
		}
		report.Matched++
		if len(report.Calls) < limit {
			report.Calls = append(report.Calls, call)
		}
	}
	return report
}

func shownAddress(result runner.Result) string {
	if result.ResolvedURL != "" {
		return result.ResolvedURL
	}
	return result.URL
}

func (d *Desk) noteCall(result runner.Result) {
	if result.IsSkipped() {
		return
	}
	d.calls.add(historyCall{
		At:         time.Now(),
		ID:         result.ID,
		Request:    result.QualifiedName(),
		Method:     result.Method,
		URL:        shownAddress(result),
		Status:     result.Status,
		StatusCode: result.StatusCode,
		DurationMs: result.DurationMs,
		Failed:     result.Failed,
		Error:      result.Error,
	})
}

func (d *Desk) noteOutcome(id string, outcome Outcome) {
	if outcome.Skipped != "" {
		return
	}
	d.calls.add(historyCall{
		At:         time.Now(),
		ID:         id,
		Request:    outcome.Request,
		Method:     outcome.Method,
		URL:        firstText(outcome.ResolvedURL, outcome.URL),
		Status:     outcome.Status,
		StatusCode: outcome.StatusCode,
		DurationMs: outcome.DurationMs,
		Failed:     outcome.Failed,
		Error:      outcome.Error,
	})
}

func firstText(preferred, fallback string) string {
	if preferred != "" {
		return preferred
	}
	return fallback
}

func (d *Desk) history(_ context.Context, current scene, arguments historyArguments) (historyReport, error) {
	if arguments.Limit < 0 || arguments.Limit > highestCalls {
		return historyReport{}, fmt.Errorf("limit must be between 1 and %d.", highestCalls)
	}
	limit := arguments.Limit
	if limit == 0 {
		limit = defaultCalls
	}
	var id string
	if hasText(arguments.Request) {
		found, err := d.find(current.stored, arguments.Request)
		if err != nil {
			return historyReport{}, err
		}
		id = found.Request.ID
	}
	return d.calls.recent(id, limit), nil
}
