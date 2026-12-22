package agent

import (
	"context"
	"errors"
	"fmt"

	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const shownFlowSteps = 200

type flowArguments struct {
	Flow      string            `json:"flow"`
	Variables map[string]string `json:"variables"`
}

type flowLine struct {
	ID          string   `json:"id"`
	Name        string   `json:"name" redact:"plain"`
	Description string   `json:"description,omitempty" redact:"plain"`
	Steps       int      `json:"steps"`
	Inputs      []string `json:"inputs,omitempty"`
}

type flowList struct {
	Flows []flowLine `json:"flows"`
}

type flowStep struct {
	Step         string         `json:"step"`
	Kind         string         `json:"kind"`
	Title        string         `json:"title" redact:"plain"`
	Status       string         `json:"status"`
	Summary      string         `json:"summary"`
	Branch       string         `json:"branch,omitempty"`
	Attempt      int            `json:"attempt,omitempty"`
	Attempts     int            `json:"attempts,omitempty"`
	HandledBy    string         `json:"handledBy,omitempty"`
	DurationMs   int64          `json:"durationMs,omitempty"`
	FailedChecks []runner.Check `json:"failedChecks,omitempty"`
	Steps        []flowStep     `json:"steps,omitempty"`
}

type flowDigest struct {
	Flow      string     `json:"flow" redact:"plain"`
	Outcome   string     `json:"outcome"`
	Message   string     `json:"message"`
	Steps     []flowStep `json:"steps"`
	MoreSteps int        `json:"moreSteps,omitempty"`
	runDigest
}

func flowInputs(flow workspace.Flow) []string {
	var inputs []string
	for _, variable := range flow.Variables {
		if variable.Input {
			inputs = append(inputs, variable.Name)
		}
	}
	return inputs
}

func (d *Desk) listFlows(_ context.Context, current scene, _ noArguments) (flowList, error) {
	list := flowList{Flows: make([]flowLine, 0, len(current.stored.Flows))}
	for _, flow := range current.stored.Flows {
		list.Flows = append(list.Flows, flowLine{ID: flow.Id, Name: flow.Name, Description: flow.Description, Steps: flow.StepCount(), Inputs: flowInputs(flow)})
	}
	return list, nil
}

func summarizeSteps(events []runner.FlowEvent, budget *int) []flowStep {
	var steps []flowStep
	for _, event := range events {
		if *budget == 0 {
			break
		}
		*budget--
		steps = append(steps, flowStep{
			Step:         event.Step,
			Kind:         event.Kind,
			Title:        event.Title,
			Status:       event.Status,
			Summary:      event.Summary,
			Branch:       event.Branch,
			Attempt:      event.Attempt,
			Attempts:     event.Attempts,
			HandledBy:    event.HandledBy,
			DurationMs:   event.DurationMs,
			FailedChecks: failedChecks(event.Checks),
			Steps:        summarizeSteps(event.Steps, budget),
		})
	}
	return steps
}

func countSteps(events []runner.FlowEvent) int {
	total := len(events)
	for _, event := range events {
		total += countSteps(event.Steps)
	}
	return total
}

func flowDigestOf(report runner.Report) flowDigest {
	digested := flowDigest{Steps: []flowStep{}, runDigest: digest(report)}
	if report.Flow == nil {
		return digested
	}
	budget := shownFlowSteps
	digested.Flow, digested.Outcome, digested.Message = report.Flow.Name, report.Flow.Outcome, report.Flow.Message
	digested.Steps = summarizeSteps(report.Flow.Steps, &budget)
	digested.MoreSteps = countSteps(report.Flow.Steps) - (shownFlowSteps - budget)
	return digested
}

func (d *Desk) runFlow(ctx context.Context, current scene, arguments flowArguments) (flowDigest, error) {
	if !hasText(arguments.Flow) {
		return flowDigest{}, errors.New("Name the flow by id or name; list_flows shows both.")
	}
	flow, err := runner.FindFlow(current.stored.Flows, arguments.Flow)
	if err != nil {
		return flowDigest{}, fmt.Errorf("%w. list_flows shows the flows with their ids.", err)
	}
	d.client.Remember(arguments.Variables)
	options := runner.Options{
		Transport: runner.Transport{Timeout: d.timeout, Insecure: d.insecure},
		Capture:   true,
	}
	observe := d.observeRun(ctx, &options)
	var report runner.Report
	d.outside(func() {
		report, err = d.client.RunFlow(ctx, current.stored, flow, options, runner.FlowWatch{Result: observe})
	})
	if err != nil {
		return flowDigest{}, err
	}
	return flowDigestOf(report), nil
}
