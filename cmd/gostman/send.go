package main

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/kerberos"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const currentFolder = "."

type headerFlags []engine.HeaderEntry

type requestFlags struct {
	environment    string
	allowProtected bool
	variables      map[string]string
	secrets        map[string]bool
	headers        headerFlags
	data           string
	timeout        timeoutFlag
	insecure       bool
	envFile        string
	files          localAccess
	aws            awsAccess
	network        *networkSettings
	netsim         conditionFlags
	conditions     engine.Conditions
	chance         *engine.Chance
	reveal         bool
}

type sending struct {
	requestFlags
	signIn     signInFlags
	workspace  string
	view       agent.View
	asJSON     bool
	fail       bool
	keep       bool
	noPrompt   bool
	positional []string
}

func (h *headerFlags) String() string {
	return ""
}

func (h *headerFlags) Set(line string) error {
	name, value, found := strings.Cut(line, ":")
	if !found || strings.TrimSpace(name) == "" {
		return errors.New("write it as name: value")
	}
	*h = append(*h, engine.HeaderEntry{Key: strings.TrimSpace(name), Value: strings.TrimSpace(value)})
	return nil
}

func (r *requestFlags) register(flags *flag.FlagSet) {
	r.variables = map[string]string{}
	flags.StringVar(&r.environment, "env", "", "")
	flags.BoolVar(&r.allowProtected, "allow-protected", false, "")
	r.secrets = variableFlags(flags, r.variables)
	flags.Var(&r.headers, "H", "")
	flags.Var(&r.headers, "header", "")
	flags.StringVar(&r.data, "d", "", "")
	flags.StringVar(&r.data, "data", "", "")
	flags.Var(&r.timeout, "timeout", "")
	flags.BoolVar(&r.insecure, "insecure", false, "")
	flags.StringVar(&r.envFile, "env-file", "", "")
	r.files.register(flags)
	r.aws.register(flags)
	r.network = networkFlags(flags)
}

func (r *requestFlags) finish() error {
	if err := mergeSecretEnvFile(r.envFile, r.variables, r.secrets); err != nil {
		return err
	}
	return r.network.check()
}

func (r requestFlags) describesRequest() bool {
	return len(r.headers) > 0 || r.data != ""
}

func (r requestFlags) open(stored runner.Collection, fileRoot string) (*agent.Client, error) {
	network, err := r.network.network(stored)
	if err != nil {
		return nil, err
	}
	access := runner.Access{AWSProfiles: r.aws.profiles(network), Kerberos: kerberos.Open}
	r.files.grant(&access, fileRoot)
	client, err := agent.NewScopedClient(runner.Options{Transport: runner.Transport{Network: network, Chance: r.chance}, Access: access}.Policy(), r.scope())
	if err != nil {
		return nil, err
	}
	client.MarkSecret(r.secrets)
	client.AllowProtected(r.allowProtected)
	if err := client.Enter(stored, r.environment, r.variables); err != nil {
		return nil, err
	}
	client.Remember(r.variables)
	return client, nil
}

func (r requestFlags) scope() redact.Scope {
	if r.reveal {
		return redact.NoValues
	}
	return redact.SecretValues
}

func (r requestFlags) compose(client *agent.Client, method, address string) (runner.Listed, error) {
	return client.Compose(agent.Draft{Method: method, URL: address, Headers: r.headers, Body: r.data})
}

func (r requestFlags) adjusted(target runner.Listed) runner.Listed {
	if r.timeout != 0 {
		target.Request.Options.TimeoutMs = int(r.timeout)
	}
	if r.insecure {
		target.Request.Options.InsecureTLS = true
	}
	if r.conditions.Set() {
		target.Request.Options.Conditions = r.conditions
	}
	return target
}

func parseSending(arguments []string) (sending, error) {
	parsed := sending{}
	flags := newFlagSet("send")
	parsed.register(flags)
	parsed.netsim.register(flags)
	flags.StringVar(&parsed.workspace, "workspace", "", "")
	flags.StringVar(&parsed.view.Select, "select", "", "")
	flags.IntVar(&parsed.view.MaxBodyBytes, "max-body", agent.DefaultBodyBytes, "")
	flags.BoolVar(&parsed.view.IncludeHeaders, "include-headers", false, "")
	flags.BoolVar(&parsed.asJSON, "json", false, "")
	flags.BoolVar(&parsed.fail, "fail", false, "")
	flags.BoolVar(&parsed.reveal, "reveal", false, "")
	flags.BoolVar(&parsed.noPrompt, noPromptFlag, false, "")
	keepFlag(flags, &parsed.keep, false)
	parsed.signIn.register(flags)

	positional, err := parseInterspersed(flags, arguments)
	switch {
	case err != nil:
		return parsed, err
	case len(positional) != 1 && len(positional) != 2:
		return parsed, errors.New("name a saved request, or give a method and a url")
	case len(positional) == 2 && givesCurlCommand(positional):
		return parsed, errCurlCommand
	case namesSavedRequest(positional) && parsed.describesRequest():
		return parsed, errors.New("--header and --data belong to a request given as a method and a url")
	case parsed.view.MaxBodyBytes < 1 || parsed.view.MaxBodyBytes > agent.HighestBodyBytes:
		return parsed, fmt.Errorf("--max-body takes a number of bytes between 1 and %d", agent.HighestBodyBytes)
	}
	parsed.positional = positional
	parsed.view.IncludeBinary = parsed.asJSON
	parsed.view.Revealable = true
	if parsed.conditions, parsed.chance, _, err = parsed.netsim.resolve(); err != nil {
		return parsed, err
	}
	return parsed, parsed.finish()
}

var errCurlCommand = errors.New("send does not read curl commands: it takes a saved request, or a method and a url, such as gostman send GET https://example.com. To send a curl command, save it in a file, run gostman import <file> --out <folder>, then gostman send --workspace <folder> <request name>")

func givesCurlCommand(positional []string) bool {
	first, _, hasWords := strings.Cut(strings.TrimSpace(positional[0]), " ")
	name := strings.ToLower(first)
	return (name == "curl" || name == "curl.exe") && (hasWords || len(positional) == 2)
}

func namesSavedRequest(positional []string) bool {
	return len(positional) == 1
}

func (s sending) collection() (runner.Collection, error) {
	if s.workspace != "" {
		return loader.Load(s.workspace)
	}
	if workspace.IsWorkspace(currentFolder) {
		return loader.Load(currentFolder)
	}
	if namesSavedRequest(s.positional) {
		if givesCurlCommand(s.positional) {
			return runner.Collection{}, errCurlCommand
		}
		return runner.Collection{}, unsavedReferenceError(s.positional[0])
	}
	return runner.Collection{}, nil
}

func namesAddress(reference string) bool {
	return strings.Contains(reference, "://")
}

func missingMethodError(address string) error {
	return fmt.Errorf("give a method before the url, for example: gostman send GET %s", address)
}

func unsavedReferenceError(reference string) error {
	if namesAddress(reference) {
		return missingMethodError(reference)
	}
	return errors.New("this folder is not a Gostman workspace; point --workspace at a workspace folder or an export file")
}

func (s sending) fileRoot() string {
	if s.workspace != "" {
		return s.workspace
	}
	return currentFolder
}

func (s sending) target(client *agent.Client, stored runner.Collection) (runner.Listed, error) {
	if namesSavedRequest(s.positional) {
		found, err := client.Find(stored, s.positional[0])
		if err != nil && givesCurlCommand(s.positional) {
			return runner.Listed{}, fmt.Errorf("%w (%s)", errCurlCommand, err)
		}
		if err != nil && namesAddress(s.positional[0]) {
			return runner.Listed{}, missingMethodError(s.positional[0])
		}
		return found, err
	}
	return s.compose(client, s.positional[0], s.positional[1])
}

func (s sending) fillPrompts(client *agent.Client, stored runner.Collection, target runner.Listed) error {
	if !canPrompt(os.Stdout, s.noPrompt) {
		return nil
	}
	marks := agent.SecretMarks(stored)
	asker := newPrompter(os.Stdout, func(name string) bool { return marks[name] || s.secrets[name] || client.IsSecret(name) })
	answers, err := asker.ask([]runner.Request{target.Request}, givenIn(s.variables))
	if err != nil {
		return err
	}
	for name := range answers {
		if asker.isSecret(name) {
			client.MarkSecret(map[string]bool{name: true})
		}
	}
	client.Remember(answers)
	return nil
}

func (s sending) prepare() (*agent.Client, runner.Listed, error) {
	stored, err := s.collection()
	if err != nil {
		return nil, runner.Listed{}, err
	}
	client, err := s.open(stored, s.fileRoot())
	if err != nil {
		return nil, runner.Listed{}, err
	}
	token, err := s.signIn.token()
	if err != nil {
		return nil, runner.Listed{}, err
	}
	client.SignIn(token)
	target, err := s.target(client, stored)
	if err == nil {
		err = s.fillPrompts(client, stored, target)
	}
	return client, s.adjusted(target), err
}

func writeJSON(out io.Writer, value any) error {
	encoder := json.NewEncoder(out)
	encoder.SetIndent("", "  ")
	encoder.SetEscapeHTML(false)
	return encoder.Encode(value)
}

func withoutMessageCodes(outcome agent.Outcome) agent.Outcome {
	if outcome.Proxy == nil {
		return outcome
	}
	proxy := *outcome.Proxy
	proxy.Localized = nil
	outcome.Proxy = &proxy
	return outcome
}

func printOutcome(stdout, stderr io.Writer, outcome agent.Outcome, asJSON, onTerminal bool) error {
	if asJSON {
		return writeJSON(stdout, outcome.Embed(outcome.Text))
	}
	summary := outcome
	if onTerminal {
		summary = withoutMessageCodes(outcome)
	}
	if err := writeJSON(stderr, summary); err != nil || outcome.Text == "" {
		return err
	}
	_, err := fmt.Fprint(stdout, endingLine(outcome.Text))
	return err
}

func endingLine(text string) string {
	if strings.HasSuffix(text, "\n") {
		return text
	}
	return text + "\n"
}

func outcomeCode(outcome agent.Outcome) int {
	switch {
	case outcome.Status == engine.FailureStatus:
		return exitUnsent
	case outcome.Failed:
		return exitFailed
	}
	return exitPassed
}

func refused(status int) bool {
	isGRPC := status < http.StatusContinue
	return isGRPC && status != 0 || status >= http.StatusBadRequest
}

func (s sending) exitCode(outcome agent.Outcome) int {
	code := outcomeCode(outcome)
	if code == exitPassed && s.fail && refused(outcome.StatusCode) {
		return exitFailed
	}
	return code
}

func sendCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseSending(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	client, target, err := parsed.prepare()
	if err != nil {
		return complain(stderr, err)
	}
	if parsed.keep {
		keeper := responseKeeper(responses.SourceCLI, "send", stderr)
		defer keeper.Close()
		client.Keep(keeping(keeper))
	}

	ctx, release := interruptContext()
	defer release()

	outcome, err := client.Send(ctx, target, parsed.view)
	if err != nil {
		return complain(stderr, errors.New(client.Text(err.Error())))
	}
	if err := printOutcome(stdout, stderr, outcome, parsed.asJSON, isTerminal(stderr)); err != nil {
		return outputFailed(stderr, err, parsed.exitCode(outcome))
	}
	warnUnresolved(stderr, "", outcome.Unresolved, nil)
	if ctx.Err() != nil {
		return exitFailed
	}
	return parsed.exitCode(outcome)
}
