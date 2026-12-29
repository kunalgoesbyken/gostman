package runner

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/rpc"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

var errPanicked = errors.New("the request stopped on an internal error")

const (
	grpcMethod    = "GRPC"
	mcpMethod     = "MCP"
	preRequest    = "Pre-request script"
	postResponse  = "Post-response script"
	checksOnly    = "Checks"
	skippedSocket = "WebSocket requests are not part of a run."
)

type session struct {
	scripts      *sandbox.Sandbox
	policy       engine.Policy
	values       *values
	once         variables
	common       *shared
	library      []Request
	libraryValue *sandbox.Reused
	hosts        []string
	learned      *hostsMemo
	modules      map[string]string
	contract     *contract
	confine      Confinement

	updateSnapshots bool
}

type job struct {
	Script      string              `json:"script"`
	Assertions  string              `json:"assertions"`
	Request     json.RawMessage     `json:"request"`
	Response    json.RawMessage     `json:"response,omitempty"`
	Layers      []scriptLayer       `json:"layers"`
	Modules     map[string]string   `json:"modules,omitempty"`
	Cookies     []engine.CookieInfo `json:"cookies"`
	Environment string              `json:"environment"`
	Drawn       *drawnValues        `json:"drawn,omitempty"`
}

var interpolators = []string{"replaceIn", "interpolate"}

type drawnValues struct {
	Placeholders []string `json:"placeholders"`
	Values       []string `json:"values"`
}

type stageRun struct {
	Tests   []Check             `json:"tests"`
	Logs    []LogLine           `json:"logs"`
	Error   string              `json:"error"`
	Writes  scopedWrites        `json:"writes"`
	Request json.RawMessage     `json:"request"`
	Flow    flow                `json:"flow"`
	Visual  string              `json:"visualization"`
	Cookies []engine.CookieInfo `json:"cookies"`
}

type exchange struct {
	skipped   string
	response  engine.Response
	tests     []Check
	logs      []LogLine
	errors    []string
	flow      flow
	visual    string
	withheld  []string
	possible  []string
	operation string
	snapshots []SnapshotUpdate
}

func hasText(text string) bool {
	return strings.TrimSpace(text) != ""
}

func (x *exchange) record(run stageRun) {
	x.tests = append(x.tests, run.Tests...)
	x.logs = append(x.logs, run.Logs...)
	if run.Error != "" {
		x.errors = append(x.errors, run.Error)
	}
	if run.Flow.Action != "" {
		x.flow = run.Flow
	}
	if run.Visual != "" {
		x.visual = run.Visual
	}
}

func (x *exchange) stop(message string) {
	x.response = engine.Failure(engine.ErrorConfig, message)
}

func (s *session) scoped(request Request) variables {
	return s.values.scoped(request, s.once)
}

func (s *session) runStage(ctx context.Context, stage string, work job, request Request) stageRun {
	layers, err := s.scriptLayers(request)
	if err != nil {
		return stageRun{Error: stage + ": " + err.Error()}
	}
	work.Layers = layers
	if work.Drawn, err = s.drawnValues(work.Script, layers); err != nil {
		return stageRun{Error: stage + ": " + err.Error()}
	}
	work.Modules = s.modules
	work.Environment = s.values.environmentName(request.Lineage)
	if err := s.scripts.Call(sandbox.ScriptCookies, &work.Cookies, s.cookiesFor(request), s.hosts); err != nil {
		return stageRun{Error: stage + ": " + err.Error()}
	}
	allowance, err := s.scripts.Allowance(request.scriptTimeout(), hasText(work.Script))
	if err != nil {
		return stageRun{Error: stage + ": " + err.Error()}
	}
	var run stageRun
	if err := s.runJob(ctx, allowance, work, &run); err != nil {
		return stageRun{Error: stage + ": " + err.Error()}
	}
	if err := s.storeScriptCookies(request, run.Cookies); err != nil {
		return stageRun{Error: stage + ": " + err.Error()}
	}
	s.keepWrites(request, run.Writes)
	if run.Error != "" {
		run.Error = stage + ": " + run.Error
	}
	return run
}

func (s *session) drawnValues(script string, layers []scriptLayer) (*drawnValues, error) {
	if !slices.ContainsFunc(interpolators, func(name string) bool { return strings.Contains(script, name) }) {
		return nil, nil
	}
	var placeholders []string
	if err := s.scripts.Call(sandbox.PendingDynamics, &placeholders, script, layers); err != nil || len(placeholders) == 0 {
		return nil, err
	}
	values, err := engine.ExpandTexts(placeholders, "{}")
	return &drawnValues{Placeholders: placeholders, Values: values}, err
}

func (s *session) runJob(ctx context.Context, allowance sandbox.Allowance, work job, run *stageRun) error {
	if hasText(work.Script) {
		refused := &refusals{}
		err := s.scripts.Isolated(ctx, allowance, s.bridge(ctx, refused), sandbox.RunJob, run, work)
		run.Logs = append(run.Logs, refused.logs()...)
		return err
	}
	return s.scripts.Shared(allowance, sandbox.RunJob, run, work)
}

type responseSource struct {
	Status       string               `json:"status"`
	StatusCode   int                  `json:"statusCode"`
	Headers      []engine.HeaderEntry `json:"headers"`
	Body         string               `json:"body"`
	BodyEncoding string               `json:"bodyEncoding"`
	Error        string               `json:"error"`
	DurationMs   int64                `json:"durationMs"`
	Size         int64                `json:"size"`
	URL          string               `json:"url"`
}

func sourceOf(response engine.Response) *responseSource {
	return &responseSource{
		Status: response.Status, StatusCode: response.StatusCode, Headers: response.Headers, Body: response.Body, BodyEncoding: response.BodyEncoding,
		Error: response.Error, DurationMs: response.DurationMs, Size: response.Size, URL: response.URL,
	}
}

func (s *session) subject(function string, sources ...any) (json.RawMessage, error) {
	var described json.RawMessage
	err := s.scripts.Call(function, &described, sources...)
	return described, err
}

func (s *session) runPreRequest(ctx context.Context, request Request, scripted step, outcome *exchange) (Request, bool, error) {
	described, err := s.subject(sandbox.RequestSubject, request, request.layers())
	if err != nil {
		return request, false, err
	}
	run := s.runStage(ctx, scripted.label, job{Script: scripted.script, Request: described}, request)
	outcome.record(run)
	if run.Error != "" {
		outcome.stop(run.Error)
		return request, false, nil
	}
	var edited Request
	if err := s.scripts.Call(sandbox.ApplyRequestEdits, &edited, request, run.Request, request.layers()); err != nil {
		return request, false, err
	}
	edited.Lineage = request.Lineage
	return edited, true, nil
}

func (s *session) runPreRequests(ctx context.Context, request Request, outcome *exchange) (Request, bool, error) {
	for _, scripted := range request.preSteps() {
		edited, proceed, err := s.runPreRequest(ctx, request, scripted, outcome)
		if err != nil || !proceed {
			return request, false, err
		}
		request = edited
	}
	return request, true, nil
}

func (s *session) transmit(ctx context.Context, request Request) (engine.Response, error) {
	if request.Method == grpcMethod {
		var call rpc.Call
		scope, _ := s.sendable(request)
		inheriting := struct {
			Request
			Inherited []engine.Layer `json:"inherited"`
		}{request, request.layers()}
		if err := s.scripts.Call(sandbox.ToGrpcCall, &call, inheriting, scope.text()); err != nil {
			return engine.Response{}, err
		}
		return rpc.Invoke(ctx, call, s.policy), nil
	}
	if request.Method == mcpMethod {
		var call mcpclient.Call
		scope, _ := s.sendable(request)
		if err := s.scripts.Call(sandbox.ToMcpCall, &call, request, scope.text()); err != nil {
			return engine.Response{}, err
		}
		call.Target.Inherited = request.layers()
		s.announce(engine.Request{Headers: call.Target.Headers, Auth: call.Target.Auth, Variables: call.Target.Variables, Inherited: call.Target.Inherited})
		return mcpclient.Invoke(ctx, call, s.policy), nil
	}
	prepared, err := s.httpRequest(request)
	if err != nil {
		return engine.Response{}, err
	}
	if prepared.Options.Stream {
		prepared.Options = withStreamBudget(prepared.Options, limits.StreamSeconds)
		return s.collectStream(ctx, prepared), nil
	}
	return engine.Send(ctx, prepared, s.policy), nil
}

func (s *session) httpRequest(request Request) (engine.Request, error) {
	var prepared engine.Request
	scope, _ := s.sendable(request)
	if err := s.scripts.Call(sandbox.ToEngineRequest, &prepared, request, scope.text(), s.cookiesFor(request)); err != nil {
		return prepared, err
	}
	prepared.Inherited = request.layers()
	s.announce(prepared)
	return prepared, nil
}

func (s *session) announce(prepared engine.Request) {
	if resolved, err := engine.Resolve(prepared); err == nil {
		prepared = resolved
	}
	s.common.announce(prepared)
}

func (s *session) storeCookies(request Request, received []engine.CookieInfo) error {
	if len(received) == 0 {
		return nil
	}
	s.common.mu.Lock()
	defer s.common.mu.Unlock()
	var merged []engine.CookieInfo
	if err := s.scripts.Call(sandbox.MergeCookies, &merged, s.common.cookies, received); err != nil {
		return err
	}
	s.common.cookies = merged
	s.common.tag(s.cookieOrigin(request), received)
	return nil
}

func (s *session) keepCookies(request Request, received []engine.CookieInfo) error {
	if request.Options.DiscardCookies {
		return nil
	}
	return s.storeCookies(request, received)
}

func (s *session) storeScriptCookies(request Request, changes []engine.CookieInfo) error {
	if len(changes) == 0 {
		return nil
	}
	var accepted []engine.CookieInfo
	if err := s.scripts.Call(sandbox.AcceptedCookies, &accepted, changes, s.hosts); err != nil {
		return err
	}
	return s.storeCookies(request, accepted)
}

func (s *session) extract(request Request, response engine.Response) error {
	if !hasText(request.Extractors) {
		return nil
	}
	allowance, err := s.scripts.ExtractAllowance(request.scriptTimeout())
	if err != nil {
		return err
	}
	var extracted extraction
	if err := s.scripts.Shared(allowance, sandbox.Extraction, &extracted, request, response); err != nil {
		return err
	}
	s.keepWrites(request, extracted.Writes)
	cleared, err := s.values.extractions.settle(s.scripts, extracted)
	if err != nil {
		return err
	}
	s.keepWrites(request, cleared)
	return nil
}

func (s *session) isWorthRunning(scripted step) (bool, error) {
	if hasText(scripted.script) {
		return true, nil
	}
	var active int
	err := s.scripts.Call(sandbox.CountActiveAssertions, &active, scripted.assertions)
	return active > 0, err
}

func (s *session) postSteps(request Request) ([]step, error) {
	var steps []step
	for _, scripted := range request.postSteps() {
		worthRunning, err := s.isWorthRunning(scripted)
		if err != nil {
			return nil, err
		}
		if worthRunning {
			steps = append(steps, scripted)
		}
	}
	return steps, nil
}

func (s *session) runPostResponse(ctx context.Context, request Request, outcome *exchange) error {
	steps, err := s.postSteps(request)
	if err != nil || len(steps) == 0 {
		return err
	}
	sent, err := s.subject(sandbox.RequestSubject, request, request.layers())
	if err != nil {
		return err
	}
	received, err := s.subject(sandbox.ResponseSubject, sourceOf(outcome.response))
	if err != nil {
		return err
	}
	for _, scripted := range steps {
		if outcome.response.Incomplete != nil {
			scripted.script = ""
		}
		outcome.record(s.runStage(ctx, scripted.label, job{
			Script:     scripted.script,
			Assertions: scripted.assertions,
			Request:    sent,
			Response:   received,
		}, request))
	}
	return s.refreshSnapshots(request, received, outcome)
}

func (s *session) isSocket(request Request) (bool, error) {
	var socket bool
	err := s.scripts.Call(sandbox.IsSocketAddress, &socket, request.URL, s.scoped(request).text())
	return socket, err
}

type pendingGeneration struct {
	Key          string   `json:"key"`
	Text         string   `json:"text"`
	Placeholders []string `json:"placeholders"`
}

func (s *session) generatedValues(request Request) (map[string]string, error) {
	generated := map[string]string{}
	if !request.hasTypedVariables() {
		return generated, nil
	}
	var pending []pendingGeneration
	if err := s.scripts.Call(sandbox.PendingGenerations, &pending, request.Vars, s.scoped(request).text()); err != nil {
		return nil, err
	}
	var placeholders []string
	for _, generation := range pending {
		placeholders = append(placeholders, generation.Placeholders...)
	}
	if len(placeholders) == 0 {
		return generated, nil
	}
	expanded, err := engine.ExpandTexts(placeholders, "{}")
	if err != nil {
		return nil, err
	}
	err = s.scripts.Call(sandbox.GeneratedTexts, &generated, pending, expanded)
	return generated, err
}

func (s *session) declaredValues(request Request) (variables, error) {
	declared := variables{}
	if !request.hasVariables() {
		return declared, nil
	}
	err := s.scripts.Call(sandbox.DeclaredVariables, &declared, request.Vars, s.scoped(request).text())
	return declared, err
}

func (s *session) withSentRows(request Request, generated map[string]string) (Request, error) {
	if !request.hasVariables() {
		return request, nil
	}
	err := s.scripts.Call(sandbox.SentVariables, &request.Vars, request.Vars, generated)
	return request, err
}

func (s *session) variableMessage(request Request) (string, error) {
	if !request.hasVariables() {
		return "", nil
	}
	var message string
	err := s.scripts.Call(sandbox.VariableMessage, &message, request.Vars, s.scoped(request).text())
	return message, err
}

func (s *session) scriptedVariableMessage(request Request) (string, error) {
	if len(request.preSteps()) == 0 {
		return "", nil
	}
	return s.variableMessage(request)
}

func (s *session) withSentVariables(request Request, generated map[string]string) (Request, string, error) {
	request, err := s.withSentRows(request, generated)
	if err != nil {
		return request, "", err
	}
	message, err := s.variableMessage(request)
	return request, message, err
}

func (s *session) withTypedVariables(request Request) (Request, string, error) {
	for {
		generated, err := s.generatedValues(request)
		if err != nil {
			return request, "", err
		}
		if len(generated) == 0 {
			return s.withSentVariables(request, generated)
		}
		if request, err = s.withSentRows(request, generated); err != nil {
			return request, "", err
		}
	}
}

func (s *session) execute(ctx context.Context, request Request) (outcome exchange, err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			outcome, err = exchange{}, fmt.Errorf("%w: %v", errPanicked, recovered)
		}
	}()
	return s.dispatch(ctx, request)
}

func (s *session) dispatch(ctx context.Context, request Request) (exchange, error) {
	var outcome exchange
	if request.LinkProblem != "" {
		outcome.stop(request.LinkProblem)
		return outcome, nil
	}
	request, message, err := s.withTypedVariables(request)
	if err != nil {
		return outcome, err
	}
	if message != "" {
		outcome.stop(message)
		return outcome, nil
	}
	socket, err := s.isSocket(request)
	if err != nil {
		return outcome, err
	}
	if socket {
		outcome.skipped = skippedSocket
		return outcome, nil
	}

	request, proceed, err := s.runPreRequests(ctx, request, &outcome)
	if err != nil || !proceed {
		return outcome, err
	}
	if outcome.flow.holdsBack() {
		outcome.skipped = outcome.flow.reason()
		return outcome, nil
	}
	message, err = s.scriptedVariableMessage(request)
	if err != nil {
		return outcome, err
	}
	if message != "" {
		outcome.stop(message)
		return outcome, nil
	}

	request, dropped := s.vetted(request)
	request, isRenewed, err := s.withFreshToken(ctx, request)
	if err != nil {
		outcome.withheld = append(dropped, heldBy(err)...)
		outcome.stop(err.Error())
		return outcome, nil
	}

	outcome.withheld, outcome.possible = s.withheldFrom(request)
	outcome.withheld = append(dropped, outcome.withheld...)
	outcome.response, err = s.transmit(ctx, request)
	if err != nil {
		return outcome, err
	}
	if err := s.keepCookies(request, outcome.response.Cookies); err != nil {
		return outcome, err
	}
	if !isRenewed && s.isRefusedToken(request, outcome.response) {
		request, err = s.renewRefusedToken(ctx, request)
		if err != nil {
			outcome.stop(err.Error())
			return outcome, nil
		}
		outcome.response, err = s.transmit(ctx, request)
		if err != nil {
			return outcome, err
		}
		if err := s.keepCookies(request, outcome.response.Cookies); err != nil {
			return outcome, err
		}
	}
	if outcome.response.Error != "" {
		return outcome, nil
	}
	if outcome.response.Incomplete == nil {
		if err := s.extract(request, outcome.response); err != nil {
			outcome.errors = append(outcome.errors, err.Error())
		}
	}
	if err := s.runPostResponse(ctx, request, &outcome); err != nil {
		return outcome, err
	}
	if err := s.checkMcpOutput(&outcome); err != nil {
		return outcome, err
	}
	return outcome, s.checkContract(request, &outcome)
}

func (s *session) checkMcpOutput(outcome *exchange) error {
	if outcome.response.Protocol != mcpclient.Protocol {
		return nil
	}
	var checks []Check
	if err := s.scripts.Call(sandbox.McpOutputChecks, &checks, outcome.response); err != nil {
		return err
	}
	outcome.tests = append(outcome.tests, checks...)
	return nil
}
