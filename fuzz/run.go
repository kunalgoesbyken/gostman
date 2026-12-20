package fuzz

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	DefaultRate     = 5
	DefaultRequests = 200
	DefaultTimeout  = 10 * time.Second
	contractRule    = "contract"
	serverRule      = "server-error"
	timeoutRule     = "timeout"
)

type Options struct {
	Rate        float64
	MaxRequests int
	Timeout     time.Duration
}

type Finding struct {
	Operation string `json:"operation"`
	Input     string `json:"input"`
	Kind      string `json:"kind"`
	Rule      string `json:"rule"`
	Severity  string `json:"severity"`
	Message   string `json:"message"`
	Status    int    `json:"status"`
}

type Report struct {
	Operations int       `json:"operations"`
	Sent       int       `json:"sent"`
	Unsent     int       `json:"unsent"`
	Capped     bool      `json:"capped"`
	Findings   []Finding `json:"findings"`
}

type headerRow struct {
	Key     string `json:"key"`
	Value   string `json:"value"`
	Enabled bool   `json:"enabled"`
}

func Run(ctx context.Context, session *runner.Session, cases []Case, options Options, observe func(Finding)) (Report, error) {
	report := Report{Findings: []Finding{}}
	rate, limit, timeout := options.Rate, options.MaxRequests, options.Timeout
	if rate <= 0 {
		rate = DefaultRate
	}
	if limit <= 0 {
		limit = DefaultRequests
	}
	if timeout <= 0 {
		timeout = DefaultTimeout
	}
	pause := time.Duration(float64(time.Second) / rate)
	operations := map[string]bool{}
	for _, c := range cases {
		if ctx.Err() != nil {
			return report, ctx.Err()
		}
		if report.Sent+report.Unsent >= limit {
			report.Capped = true
			return report, nil
		}
		operations[c.Target.Key] = true
		report.Operations = len(operations)
		request, err := requestOf(c, timeout)
		if err != nil {
			return report, err
		}
		sent := session.Send(ctx, request, "", nil)
		if sent.Response.Error != "" && !timedOut(sent.Response) {
			report.Unsent++
			continue
		}
		report.Sent++
		for _, found := range judge(c, sent) {
			report.Findings = append(report.Findings, found)
			if observe != nil {
				observe(found)
			}
		}
		select {
		case <-ctx.Done():
		case <-time.After(pause):
		}
	}
	return report, nil
}

func timedOut(response engine.Response) bool {
	return response.Error == engine.ErrorTimeout
}

func judge(c Case, sent runner.Outcome) []Finding {
	base := Finding{Operation: c.Target.Key, Input: c.Label, Kind: c.Kind, Status: sent.Response.StatusCode}
	var found []Finding
	add := func(rule, severity, message string) {
		finding := base
		finding.Rule, finding.Severity, finding.Message = rule, severity, message
		found = append(found, finding)
	}
	switch {
	case timedOut(sent.Response):
		add(timeoutRule, "medium", "No answer before the timeout")
	case sent.Response.StatusCode >= 500:
		add(serverRule, "high", "The server answered "+sent.Response.Status)
	}
	for _, check := range sent.Result.Tests {
		if check.Kind == runner.ContractKind && !check.Passed {
			add(contractRule, "medium", check.Name+": "+check.Message)
		}
	}
	return found
}

func requestOf(c Case, timeout time.Duration) (runner.Request, error) {
	request := runner.Request{
		Name:    c.Target.Key,
		Method:  c.Target.Method,
		URL:     "{{" + openapi.BaseURLVariable + "}}" + urlOf(c),
		Auth:    c.Target.Auth,
		Options: engine.Options{TimeoutMs: int(timeout.Milliseconds())},
	}
	var rows []headerRow
	for _, input := range c.Target.Params {
		if value, present := c.Params[ParamKey(input)]; present && input.In == "header" {
			rows = append(rows, headerRow{Key: input.Name, Value: Text(value), Enabled: true})
		}
	}
	if c.HasBody {
		body, err := json.Marshal(c.Body)
		if err != nil {
			return request, err
		}
		request.Body, request.BodyType = string(body), "json"
		rows = append(rows, headerRow{Key: "Content-Type", Value: c.Target.ContentType, Enabled: true})
	}
	if len(rows) > 0 {
		encoded, err := json.Marshal(rows)
		if err != nil {
			return request, err
		}
		request.Headers = string(encoded)
	}
	return request, nil
}

func urlOf(c Case) string {
	path := c.Target.Path
	var query []string
	for _, input := range c.Target.Params {
		value, present := c.Params[ParamKey(input)]
		if !present {
			continue
		}
		switch input.In {
		case "path":
			path = strings.ReplaceAll(path, "{"+input.Name+"}", url.PathEscape(Text(value)))
		case "query":
			query = append(query, url.QueryEscape(input.Name)+"="+url.QueryEscape(Text(value)))
		}
	}
	if len(query) == 0 {
		return path
	}
	return path + "?" + strings.Join(query, "&")
}
