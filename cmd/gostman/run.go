package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/kerberos"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/responses"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type overrides map[string]string

func (o overrides) String() string {
	return ""
}

func (o overrides) Set(pair string) error {
	name, value, found := strings.Cut(pair, "=")
	if !found || name == "" {
		return errors.New("write it as key=value")
	}
	o[name] = value
	return nil
}

type switchFlag struct {
	on  bool
	set bool
}

func (s *switchFlag) String() string {
	return strconv.FormatBool(s != nil && s.on)
}

func (s *switchFlag) IsBoolFlag() bool {
	return true
}

func (s *switchFlag) Set(text string) error {
	on, err := strconv.ParseBool(text)
	if err != nil {
		return err
	}
	s.on, s.set = on, true
	return nil
}

var ciVariables = []string{"CI", "GITHUB_ACTIONS", "GITLAB_CI", "TF_BUILD", "CIRCLECI", "BITBUCKET_BUILD_NUMBER", "BUILDKITE", "JENKINS_URL", "TEAMCITY_VERSION"}

func inCI() bool {
	for _, name := range ciVariables {
		switch strings.ToLower(os.Getenv(name)) {
		case "", "0", "false":
		default:
			return true
		}
	}
	return false
}

type reachFlags struct {
	files   localAccess
	aws     awsAccess
	network *networkSettings
}

type contractFlags struct {
	contract    string
	coverage    bool
	minCoverage float64
}

type simulation struct {
	netsim     conditionFlags
	netsimSeed uint64
}

type invocation struct {
	reachFlags
	contractFlags
	simulation
	path     string
	flow     string
	options  runner.Options
	reports  []reporterSpec
	redact   bool
	autoCI   bool
	strict   bool
	doubts   []string
	secrets  map[string]bool
	extras   runExtras
	monitor  monitorFlags
	compare  compareFlags
	command  string
	keep     bool
	noPrompt bool
}

type runFlags struct {
	parsed    invocation
	delay     time.Duration
	timeout   timeoutFlag
	reporters reporterFlags
	output    string
	redacting switchFlag
	signIn    signInFlags
}

func takesValue(flags *flag.FlagSet, argument string) bool {
	name, isFlag := strings.CutPrefix(argument, "-")
	name = strings.TrimPrefix(name, "-")
	if !isFlag || strings.Contains(name, "=") {
		return false
	}
	known := flags.Lookup(name)
	if known == nil {
		return false
	}
	boolean, isBoolean := known.Value.(interface{ IsBoolFlag() bool })
	return !isBoolean || !boolean.IsBoolFlag()
}

func endOfOptions(flags *flag.FlagSet, arguments []string) int {
	for index := 0; index < len(arguments); index++ {
		if arguments[index] == "--" {
			return index
		}
		if takesValue(flags, arguments[index]) {
			index++
		}
	}
	return len(arguments)
}

func parseOptions(flags *flag.FlagSet, arguments []string) ([]string, error) {
	var positional []string
	for {
		if err := flags.Parse(arguments); err != nil {
			return nil, err
		}
		if flags.NArg() == 0 {
			return positional, nil
		}
		positional = append(positional, flags.Arg(0))
		arguments = flags.Args()[1:]
	}
}

func parseInterspersed(flags *flag.FlagSet, arguments []string) ([]string, error) {
	end := endOfOptions(flags, arguments)
	positional, err := parseOptions(flags, arguments[:end])
	if err != nil || end == len(arguments) {
		return positional, err
	}
	return append(positional, arguments[end+1:]...), nil
}

func newRunFlags(name string) (*flag.FlagSet, *runFlags) {
	state := &runFlags{parsed: invocation{command: name, options: runner.Options{Variables: map[string]string{}}}}
	parsed := &state.parsed
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&parsed.options.Environment, "env", "", "")
	flags.BoolVar(&parsed.options.AllowProtected, "allow-protected", false, "")
	flags.StringVar(&parsed.options.Folder, "folder", "", "")
	parsed.secrets = variableFlags(flags, parsed.options.Variables)
	parsed.options.Secrets = parsed.secrets
	flags.BoolVar(&parsed.options.Bail, "bail", false, "")
	timeValue(flags, "delay", &state.delay, time.Millisecond)
	flags.Var(&state.timeout, "timeout", "")
	flags.BoolVar(&parsed.options.Insecure, "insecure", false, "")
	parsed.files.register(flags)
	parsed.aws.register(flags)
	flags.Var(&state.reporters, "reporter", "")
	flags.StringVar(&state.output, "output", "", "")
	flags.StringVar(&state.output, "out", "", "")
	jsonFlag(flags, func(format string) { _ = state.reporters.Set(format) })
	flags.Var(&state.redacting, "redact", "")
	flags.BoolVar(&parsed.strict, "strict", false, "")
	flags.IntVar(&parsed.options.Retry, "retry", 0, "")
	flags.StringVar(&parsed.contract, "contract", "", "")
	flags.BoolVar(&parsed.options.UpdateSnapshots, "update-snapshots", false, "")
	flags.BoolVar(&parsed.coverage, "coverage", false, "")
	flags.Float64Var(&parsed.minCoverage, "min-coverage", 0, "")
	parsed.extras.register(flags, &parsed.options)
	parsed.network = networkFlags(flags)
	parsed.netsim.register(flags)
	state.signIn.register(flags)
	parsed.monitor.register(flags)
	parsed.compare.register(flags)
	keepFlag(flags, &parsed.keep, false)
	return flags, state
}

func (r *runFlags) usesRunOnlyFlags() bool {
	options := r.parsed.options
	return options.Folder != "" || r.parsed.extras.dataFile != "" || options.Iterations > 0 || len(options.Rows) > 0 || options.RowLabel != "" || options.Parallel > 0 ||
		len(options.Only) > 0 || len(options.Tags) > 0 || len(options.ExcludeTags) > 0 || options.Bail || r.delay > 0 || options.Retry != 0
}

func (r *runFlags) finish(path string) (invocation, error) {
	parsed := r.parsed
	var err error
	switch {
	case parsed.flow != "" && r.usesRunOnlyFlags():
		return parsed, errors.New("--folder, --data, --iterations, --row, --row-label, --parallel, --only, --tags, --exclude-tags, --bail, --delay and --retry do not apply to a flow")
	case (parsed.coverage || parsed.minCoverage != 0) && parsed.contract == "":
		return parsed, errors.New("--coverage and --min-coverage need --contract <spec>, the OpenAPI spec whose operations are counted")
	case parsed.options.UpdateSnapshots && !workspace.IsWorkspace(path):
		return parsed, errors.New("--update-snapshots rewrites request files, so it needs a workspace folder to run, not an export, a Bruno folder or a file that is read in memory")
	case parsed.options.UpdateSnapshots && parsed.flow != "":
		return parsed, errors.New("--update-snapshots does not apply to a flow")
	case parsed.monitor.repeating() && r.timeout == engine.NoTimeoutMs:
		return parsed, errors.New("--timeout none does not apply to a monitor: a request that never answers would stop every later check")
	case parsed.minCoverage < 0 || parsed.minCoverage > 100:
		return parsed, errors.New("--min-coverage takes a percentage from 0 to 100")
	case parsed.flow != "" && (parsed.coverage || parsed.minCoverage != 0):
		return parsed, errors.New("--coverage and --min-coverage do not apply to a flow")
	}
	parsed.redact = r.redacting.on
	if !r.redacting.set && inCI() {
		parsed.redact, parsed.autoCI = true, true
	}
	if err := parsed.monitor.validate(); err != nil {
		return parsed, err
	}
	if err := parsed.compare.validate(parsed.monitor.repeating()); err != nil {
		return parsed, err
	}
	if parsed.compare.fromStore() && !parsed.monitor.noRecord {
		parsed.monitor.record = true
	}
	if !parsed.monitor.repeating() || len(r.reporters) > 0 || r.output != "" {
		if parsed.reports, err = r.reporters.resolve(r.output); err != nil {
			return parsed, err
		}
	}
	if err := parsed.extras.validate(parsed.options); err != nil {
		return parsed, err
	}
	if err := parsed.network.check(); err != nil {
		return parsed, err
	}
	if parsed.monitor.repeating() && parsed.netsim.any() {
		return parsed, errors.New("--network, --latency, --down, --up, --drop-rate and --seed do not apply to a monitor: simulated slowness or drops would show up as real failures in its history and notifications")
	}
	if parsed.options.Conditions, parsed.options.Chance, parsed.netsimSeed, err = parsed.netsim.resolve(); err != nil {
		return parsed, err
	}
	if parsed.monitor.repeating() {
		parsed.options.Conditions = engine.ConditionsNone()
		parsed.options.BoundWaits = true
	}
	if parsed.options.SignIn, err = r.signIn.token(); err != nil {
		return parsed, err
	}
	if err := parsed.extras.apply(&parsed.options, capturesExchanges(parsed.reports), parsed.secrets); err != nil {
		return parsed, err
	}
	if err := parsed.options.CheckIterations(); err != nil {
		return parsed, err
	}
	parsed.path = path
	parsed.files.grant(&parsed.options.Access, parsed.path)
	parsed.options.Kerberos = kerberos.Open
	parsed.options.Delay = r.delay
	parsed.options.Timeout = r.timeout.duration()
	return parsed, nil
}

func parseInvocation(arguments []string) (invocation, error) {
	flags, state := newRunFlags("run")
	flags.StringVar(&state.parsed.flow, "flow", "", "")
	flags.BoolVar(&state.parsed.noPrompt, noPromptFlag, false, "")
	var named workspaceFlag
	named.register(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err == nil {
		positional, err = named.join(positional)
	}
	positional = inThisFolder(positional)
	switch {
	case err != nil:
		return state.parsed, err
	case len(positional) != 1:
		return state.parsed, errors.New("name exactly one export file or workspace folder to run" + hereHint)
	}
	return state.finish(positional[0])
}

func complain(stderr io.Writer, err error) int {
	fmt.Fprintf(stderr, "%s: %s\n", programName, report.Printable(err.Error()))
	return exitUsage
}

func outputFailed(stderr io.Writer, err error, code int) int {
	fmt.Fprintf(stderr, "%s: %s\n", programName, report.Printable(err.Error()))
	return max(code, exitFailed)
}

type deliveryError struct {
	error
}

func (e deliveryError) Unwrap() error {
	return e.error
}

func (i invocation) failed(stderr io.Writer, outcome runner.Report, err error) int {
	var undelivered deliveryError
	if !errors.As(err, &undelivered) {
		return complain(stderr, err)
	}
	return outputFailed(stderr, err, i.codeOf(outcome, stderr))
}

func runCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseInvocation(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	return parsed.launch(stdout, stderr)
}

func (i invocation) launch(stdout, stderr *os.File) int {
	stored, err := loader.Load(i.path)
	if err != nil {
		return complain(stderr, err)
	}
	for _, warning := range stored.Warnings {
		fmt.Fprintf(stderr, "warning: %s\n", report.Printable(warning))
	}
	for _, doubt := range stored.Doubts {
		fmt.Fprintf(stderr, "warning: %s\n", oneLine(doubt))
	}
	i.doubts = stored.Doubts
	warnShortData(stderr, i.options)
	if i.autoCI {
		fmt.Fprintln(stderr, "note: CI was detected, so secret values are replaced with {{name}} in the output; pass --redact=false to show them")
	}
	noteDefaultEnvironment(stderr, stored, i.options)
	if i.options.Conditions.Set() && !i.monitor.repeating() {
		describeConditions(i.options.Conditions, i.netsimSeed, stderr)
	}
	if i.options.Network, err = i.network.network(stored); err != nil {
		return complain(stderr, err)
	}
	i.options.AWSProfiles = i.aws.profiles(i.options.Network)
	if i.options.Contract, err = loadContract(i.contract, i.options.Network); err != nil {
		return complain(stderr, err)
	}
	if i.compare.comparing() && !i.compare.fromStore() {
		if i.compare.baseline, err = readBaseline(i.compare.source); err != nil {
			return complain(stderr, err)
		}
	}
	if err := i.fillPrompts(stored, stdout); err != nil {
		return complain(stderr, err)
	}
	if i.keep {
		keeper := responseKeeper(responses.SourceCLI, i.command, stderr)
		defer keeper.Close()
		i.options.Keep = keeping(keeper)
	}
	return i.execute(stored, stdout, stderr)
}

func (i invocation) pipeline() func(context.Context, runner.Collection, runner.Options, func(runner.Result)) (runner.Report, error) {
	if i.redact || i.options.UpdateSnapshots {
		return agent.Redacting(i.secrets)
	}
	return runner.Run
}

func (i invocation) execute(stored runner.Collection, stdout, stderr *os.File) int {
	ctx, release := interruptContext()
	defer release()

	warned := map[string]bool{}
	if i.monitor.repeating() {
		return i.monitored(ctx, stored, warned, stdout, stderr)
	}
	outcome, scrub, err := i.cycle(ctx, stored, warned, stdout, stderr)
	if err != nil {
		return i.failed(stderr, outcome, err)
	}
	code := i.codeOf(outcome, stderr)
	_, target := i.targetOf(outcome)
	previous, unread := i.previousRun(target)
	record := i.record(outcome, code, scrub, stderr)
	code = i.compared(previous, unread, record, code, stderr)
	i.announce(ctx, record, false, stderr)
	if ctx.Err() != nil {
		return exitFailed
	}
	return code
}

func (i invocation) cycle(ctx context.Context, stored runner.Collection, warned map[string]bool, stdout, stderr *os.File) (runner.Report, func(string) string, error) {
	var recorded *agent.Recorded
	var scrub func(string) string
	if i.monitor.keepsText() {
		folder := i.options.Folder
		if i.flow != "" {
			folder = ""
		}
		var err error
		if recorded, err = agent.NewRecorded(stored, folder, i.options, i.redact); err != nil {
			return runner.Report{}, nil, err
		}
		scrub = recorded.Text
	}
	var flow workspace.Flow
	if i.flow != "" {
		var err error
		if flow, err = chooseFlow(stored, i.flow); err != nil {
			return runner.Report{}, scrub, err
		}
	}
	opened, err := openReports(i.reports, stdout, i.monitor.repeating(), i.coverage)
	if err != nil {
		return runner.Report{}, scrub, err
	}
	defer opened.close()
	reporters := opened.reporters
	stepping := stepReporters(reporters)

	onResult := func(result runner.Result) {
		for _, reporter := range reporters {
			reporter.Request(result)
		}
		warnUnresolved(stderr, result.QualifiedName(), firstMentions(warned, result.Unresolved), result.Secret)
	}
	var outcome runner.Report
	if i.flow != "" {
		watch := runner.FlowWatch{Result: onResult, Step: func(event runner.FlowEvent) {
			for _, reporter := range stepping {
				reporter.Step(event)
			}
		}}
		if recorded != nil {
			outcome, err = recorded.RunFlow(ctx, stored, flow, i.options, watch)
		} else {
			outcome, err = i.flowPipeline()(ctx, stored, flow, i.options, watch)
		}
	} else {
		if recorded != nil {
			outcome, err = recorded.Run(ctx, stored, i.options, onResult)
		} else {
			outcome, err = i.pipeline()(ctx, stored, i.options, onResult)
		}
	}
	if err != nil {
		return runner.Report{}, scrub, err
	}
	outcome.Collection = i.path
	for _, reporter := range reporters {
		if err := reporter.Finish(outcome); err != nil {
			return outcome, scrub, deliveryError{err}
		}
	}
	if i.options.UpdateSnapshots {
		updated, err := runner.UpdateSnapshotFiles(i.path, outcome.Results)
		if err != nil {
			return outcome, scrub, deliveryError{err}
		}
		fmt.Fprintf(stderr, "updated %s in %s\n", plural(updated, "snapshot"), i.path)
	}
	return outcome, scrub, nil
}

func noteDefaultEnvironment(stderr io.Writer, stored runner.Collection, options runner.Options) {
	if options.Environment != "" || options.Folder != "" || len(stored.Environments) < 2 {
		return
	}
	if chosen, err := stored.ChooseEnvironment("", ""); err == nil && chosen.Name != "" {
		fmt.Fprintf(stderr, "note: no --env was given, so the environment %q (the first of %d) is used\n", chosen.Name, len(stored.Environments))
	}
}

func (i invocation) strictCode(outcome runner.Report, code int, stderr io.Writer) int {
	problems := append(slices.Clone(i.doubts), outcome.Gaps()...)
	for _, problem := range problems {
		fmt.Fprintf(stderr, "%s: strict: %s\n", programName, oneLine(problem))
	}
	if len(problems) > 0 && code == exitPassed {
		return exitFailed
	}
	return code
}

func (i invocation) codeOf(outcome runner.Report, stderr io.Writer) int {
	code := reportCode(outcome)
	switch {
	case i.strict:
		code = i.strictCode(outcome, code, stderr)
	case outcome.Summary.Requests == 0:
		fmt.Fprintln(stderr, "warning: no request ran. The collection has no requests, or the selection matched none")
	}
	if i.minCoverage > 0 && outcome.Coverage != nil && !outcome.Coverage.Meets(i.minCoverage) {
		fmt.Fprintf(stderr, "%s: %s\n", programName, outcome.Coverage.Shortfall(i.minCoverage))
		if code == exitPassed {
			return exitFailed
		}
	}
	return code
}

func reportCode(report runner.Report) int {
	if !report.HasFailed() {
		return exitPassed
	}
	for _, result := range report.Results {
		if result.Status == engine.FailureStatus && result.Handled == "" {
			return exitUnsent
		}
	}
	return exitFailed
}

func isFolder(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}
