package runner

import (
	"context"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/openapi"
)

type Selection struct {
	Environment string
	Folder      string
	Only        []string
	Tags        []string
	ExcludeTags []string
}

type Iteration struct {
	Data       []datafile.Row
	Rows       []int
	RowLabel   string
	Iterations int
	Parallel   int
}

type Transport struct {
	Network       *engine.Network
	Conditions    engine.Conditions
	Chance        *engine.Chance
	Insecure      bool
	Timeout       time.Duration
	StreamTimeout time.Duration
	BoundWaits    bool
}

type Access struct {
	SignIn      engine.Token
	Files       engine.FileReader
	OpenFile    engine.FileOpener
	RawSockets  bool
	AWSProfiles engine.AWSProfiles
	Kerberos    engine.KerberosProvider
	Permit      func(host string) bool
}

type Options struct {
	Selection
	Iteration
	Transport
	Access
	Variables       map[string]string
	Secrets         map[string]bool
	Bail            bool
	Retry           int
	Delay           time.Duration
	AllowProtected  bool
	UpdateSnapshots bool
	Capture         bool
	Contract        *openapi.Contract
	OnPlanned       func(requests int)
	Keep            func(Request, engine.Response)
}

func (o Options) Policy() engine.Policy {
	policy := engine.Policy{Network: o.Network, ReadFile: o.Files, OpenFile: o.OpenFile, RawSockets: o.RawSockets, AWSProfiles: o.AWSProfiles, Kerberos: o.Kerberos, Permit: o.Permit, Chance: o.Chance, ProxyOverrides: true}
	if o.BoundWaits {
		policy.NoTimeoutLimit = engine.DefaultTimeout
		if o.Timeout > 0 {
			policy.NoTimeoutLimit = o.Timeout
		}
	}
	return policy
}

func identify(request Request, folder string) Result {
	return Result{
		ID:     request.ID,
		Name:   request.Name,
		Folder: folder,
		Method: request.Method,
		URL:    request.URL,
		Tests:  []Check{},
		Logs:   []LogLine{},
	}
}

func hasFailedCheck(tests []Check) bool {
	for _, check := range tests {
		if !check.Passed {
			return true
		}
	}
	return false
}

func (s *session) describe(request Request, folder string, outcome exchange) Result {
	result := identify(request, folder)
	result.flow = outcome.flow
	if outcome.skipped != "" {
		result.Skipped = outcome.skipped
		return result
	}
	response := outcome.response
	result.Status = response.Status
	result.StatusCode = response.StatusCode
	result.Protocol = response.Protocol
	result.StreamEnd = response.StreamEnd
	result.Proxy = response.Proxy
	result.DurationMs = response.DurationMs
	result.Unresolved, result.Withheld = parted(response.Unresolved, outcome.possible)
	result.Withheld = append(outcome.withheld, result.Withheld...)
	result.Tests = append(result.Tests, outcome.tests...)
	result.Logs = append(result.Logs, outcome.logs...)
	result.Visual = outcome.visual
	result.Operation = outcome.operation
	result.Snapshots = outcome.snapshots
	result.Error = strings.Join(outcome.errors, "\n")
	if response.Error != "" {
		result.Error = response.Body
	}
	result.Failed = result.Error != "" || response.Failed || hasFailedCheck(result.Tests)
	result.Secret = s.markedAmong(result.Unresolved)
	if result.Failed && response.Error == "" {
		result.Response = s.excerptOf(request, response)
	}
	if response.Failed && response.Protocol == mcpclient.Protocol {
		result.Failure = mcpclient.ToolErrorText(response.Body)
	}
	if response.Incomplete != nil {
		result.Failure = response.Incomplete.Text
	}
	return result
}

func (s *session) attempt(ctx context.Context, request Request, folder string, captured bool) Result {
	outcome, err := s.execute(ctx, request)
	if err != nil {
		outcome.stop(err.Error())
	}
	s.common.keep(request, outcome)
	result := s.describe(request, folder, outcome)
	result.ResolvedURL = s.shownURL(request, outcome.response.URL)
	if captured && !result.IsSkipped() {
		result.Exchange = capture(request, outcome.response)
	}
	return result
}

func Run(ctx context.Context, stored Collection, options Options, observe func(Result)) (Report, error) {
	session, err := NewSession(options.Policy())
	if err != nil {
		return Report{}, err
	}
	session.AllowProtected(options.AllowProtected)
	if err := session.Enter(stored, options.Folder, options.Environment, options.Variables); err != nil {
		return Report{}, err
	}
	return session.Run(ctx, stored, options, observe)
}
