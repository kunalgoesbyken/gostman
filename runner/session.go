package runner

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

type Session struct {
	state            *session
	resolved         map[string]string
	allowProtected   bool
	usedEnvironments []string
}

type Outcome struct {
	Result   Result
	Response engine.Response
}

func NewSession(policy engine.Policy) (*Session, error) {
	scripts, err := sandbox.New()
	if err != nil {
		return nil, err
	}
	state := &session{scripts: scripts, policy: policy, values: newValues(), common: newShared()}
	return &Session{state: state}, nil
}

type Entry struct {
	stored   Collection
	primary  Environment
	chosen   map[string]string
	used     []Environment
	slots    map[string]*environmentSlot
	resolved map[string]string
	folderID string
}

func (s *Session) Enter(stored Collection, folder, name string, overrides map[string]string) error {
	entry, err := s.PrepareEntry(context.Background(), stored, folder, name, overrides)
	if err != nil {
		return err
	}
	return s.Apply(entry)
}

func (s *Session) PrepareEntry(ctx context.Context, stored Collection, folder, name string, overrides map[string]string) (Entry, error) {
	folderID, err := s.folderID(stored.Folders, folder)
	if err != nil {
		return Entry{}, err
	}
	primary, byCollection, err := stored.environmentsFor(folderID, name)
	if err != nil {
		return Entry{}, err
	}
	chosen := map[string]string{}
	used := []Environment{primary}
	for _, collection := range slices.Sorted(maps.Keys(byCollection)) {
		chosen[collection] = byCollection[collection].Id
		used = append(used, byCollection[collection])
	}
	if err := s.refuseProtected(stored, used); err != nil {
		return Entry{}, err
	}
	slots, resolved, err := startingSlots(ctx, stored.Environments, stored.Folders, used, overrides)
	if err != nil {
		return Entry{}, err
	}
	return Entry{stored: stored, primary: primary, chosen: chosen, used: used, slots: slots, resolved: resolved, folderID: folderID}, nil
}

func (s *Session) Apply(entry Entry) error {
	if err := s.LoadCollectionVariables(entry.stored); err != nil {
		return err
	}
	s.state.values.useEnvironments(entry.primary.Id, entry.slots, entry.chosen, entry.stored.lineages()(entry.folderID))
	s.usedEnvironments = environmentIDs(entry.used)
	s.resolved = entry.resolved
	s.state.common.keepSecrets(entry.resolved)
	s.state.common.keepMarked(markedSecrets(entry.stored))
	return nil
}

func startingSlots(ctx context.Context, environments []Environment, folders []Folder, used []Environment, overrides map[string]string) (map[string]*environmentSlot, map[string]string, error) {
	slots := map[string]*environmentSlot{}
	resolved := map[string]string{}
	for _, environment := range used {
		if slots[environment.Id] != nil {
			continue
		}
		found, err := resolveReferences(ctx, environments, folders, environment, overrides)
		if err != nil {
			return nil, nil, err
		}
		if slots[environment.Id], err = startingSlot(environments, folders, environment, overrides, found); err != nil {
			return nil, nil, err
		}
		maps.Copy(resolved, found)
	}
	return slots, resolved, nil
}

func (s *Session) LoadCollectionVariables(stored Collection) error {
	process, globals, collection, err := baseScopes(stored)
	if err != nil {
		return err
	}
	s.state.values.load(process, globals, collection)
	s.state.common.useProviders(stored)
	return nil
}

func (s *Session) UseContract(spec *openapi.Contract) {
	s.state.contract = newContract(spec)
}

func (s *Session) Environment() string {
	return s.state.values.primaryName()
}

func (s *Session) Set(overrides map[string]string) {
	s.state.values.setEnvironment(overrides)
}

func (s *Session) SignIn(token engine.Token) {
	s.state.common.signIn = token
}

func (s *Session) Remember(values map[string]string) {
	s.state.values.remember(values)
	s.state.vouch(anyOrigin, values)
}

func (s *Session) Watch(witness func(engine.Request)) {
	s.state.common.watch(witness)
}

func (s *Session) Keep(keeper func(Request, engine.Response)) {
	s.state.common.keepWith(keeper)
}

func (v variables) plain() map[string]string {
	values := make(map[string]string, len(v))
	for name, raw := range v {
		values[name] = plainText(raw)
	}
	return values
}

func EnvironmentValues(e Environment) (map[string]string, error) {
	parsed, err := parseVariables(e.Variables)
	return parsed.plain(), err
}

func (s *Session) Variables() map[string]string {
	return s.state.values.current().plain()
}

func (s *Session) Observed() map[string]string {
	return s.state.common.observedList()
}

func (s *Session) Cookies() []engine.CookieInfo {
	return s.state.common.cookieList()
}

func (s *Session) Tokens() []engine.OAuth2 {
	return s.state.common.tokenList()
}

func (s *Session) Send(ctx context.Context, request Request, folder string, arguments map[string]string) Outcome {
	if request.hasScript() {
		sandbox.Warm()
	}
	s.state.once = variables{}
	s.state.once.override(arguments)
	s.state.vouch(anyOrigin, arguments)
	exchanged, err := s.state.execute(ctx, request)
	s.state.once = nil
	s.state.common.publish(s.state.scoped(request).plain())
	if err != nil {
		exchanged.stop(err.Error())
	}
	s.state.keep(request, &exchanged)
	result := s.state.describe(request, folder, exchanged)
	result.ResolvedURL = s.state.shownURL(request, exchanged.response.URL)
	return Outcome{Result: result, Response: exchanged.response}
}

func (s *Session) setUp(stored Collection, options Options) (plan, error) {
	s.state.common.addMarked(options.Secrets)
	if options.Keep != nil {
		s.state.common.keepWith(options.Keep)
	}
	planned, err := prepare(s.state.scripts, stored, options)
	if err != nil {
		return plan{}, err
	}
	if planned.scripted() {
		sandbox.Warm()
	}
	folderID, err := s.folderID(stored.Folders, options.Folder)
	if err != nil {
		return plan{}, err
	}
	if err := s.LoadCollectionVariables(stored); err != nil {
		return plan{}, err
	}
	s.state.values.focusOn(stored.lineages()(folderID))
	s.state.modules = stored.Modules
	if options.SignIn != (engine.Token{}) {
		s.state.common.signIn = options.SignIn
	}
	s.state.contract = newContract(options.Contract)
	s.state.updateSnapshots = options.UpdateSnapshots
	s.state.values.remember(options.Variables)
	for _, row := range options.Data {
		s.state.vouch(anyOrigin, variables(row).plain())
	}
	return planned, s.state.learn(planned.library)
}

func (s *Session) Run(ctx context.Context, stored Collection, options Options, observe func(Result)) (Report, error) {
	if err := options.CheckIterations(); err != nil {
		return Report{}, err
	}
	planned, err := s.setUp(stored, options)
	if err != nil {
		return Report{}, err
	}
	total := len(planned.requests) * options.iterationCount()
	if options.OnPlanned != nil {
		options.OnPlanned(total)
	}
	started := time.Now()
	results := s.state.runAll(ctx, planned, options, observe)
	report := Report{
		Version:     ReportVersion,
		Environment: s.state.values.environmentNames(),
		StartedAt:   started.UTC(),
		DurationMs:  time.Since(started).Milliseconds(),
		Summary:     summarize(results, total),
		Results:     results,
	}
	report.locate(stored.Files)
	if report.Coverage, err = s.state.coverageOf(results); err != nil {
		return Report{}, err
	}
	if options.isIterating() {
		report.Iterations = options.iterationCount()
	}
	if options.Parallel > 1 {
		report.Parallel = options.Parallel
	}
	return report, nil
}

func (s *Session) Normalize(draft any) (Request, error) {
	var request Request
	return request, s.state.scripts.Call(sandbox.NormalizeRequest, &request, draft)
}

func plainText(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	return string(raw)
}
