package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mock"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	emptyVariables  = "{}"
	noExampleAdvice = "Routes marked no-example have no saved response. Save one in the Gostman app, record real ones with gostman capture --upstream <url> --workspace <folder>, or serve an OpenAPI spec with gostman mock --openapi <spec>."
)

func folderVariables(stored runner.Collection) map[string]string {
	values := map[string]string{}
	for _, folder := range stored.Folders {
		own, err := runner.EnvironmentValues(runner.Environment{Name: folder.Name, Variables: folder.CollectionVariables})
		if err != nil {
			continue
		}
		for name, value := range own {
			if _, taken := values[name]; !taken {
				values[name] = value
			}
		}
	}
	return values
}

func variablesOf(folder *workspace.Workspace, name string) (string, error) {
	stored, err := runner.FromWorkspace(folder.Collection())
	if err != nil {
		return "", err
	}
	session, err := runner.NewSession(runner.Options{}.Policy())
	if err != nil {
		return "", err
	}
	if err := session.LoadCollectionVariables(runner.WithFolderFiles(stored, folder)); err != nil {
		return "", err
	}
	values := map[string]any{}
	for key, value := range session.Variables() {
		values[key] = value
	}
	for key, value := range folderVariables(stored) {
		values[key] = value
	}
	if len(stored.Environments) > 0 {
		environment, err := stored.ChooseEnvironment("", name)
		if err != nil {
			return "", err
		}
		chosen, err := stored.ResolvedVariables(environment)
		if err != nil {
			return "", err
		}
		if err := json.Unmarshal([]byte(chosen), &values); err != nil {
			return "", err
		}
	}
	encoded, err := json.Marshal(values)
	return string(encoded), err
}

func printRoutes(stdout io.Writer, routes []mock.Route) {
	missing := false
	for _, route := range routes {
		detail := route.ExampleName
		if route.Reason != "" {
			detail = route.Reason
		}
		missing = missing || route.State == mock.StateNoExample
		fmt.Fprintf(stdout, "%-10s %-7s %-28s %s  %s\n", route.State, report.Printable(route.Method), report.Printable(route.Path), report.Printable(route.Name), report.Printable(detail))
	}
	if missing {
		fmt.Fprintf(stdout, "\n%s\n", noExampleAdvice)
	}
}

func printEntry(stdout io.Writer, verbose bool) func(mock.Entry) {
	return func(entry mock.Entry) {
		fmt.Fprintf(stdout, "%s  %-7s %-28s %d  %d ms%s\n", entry.Time.Format("15:04:05"), report.Printable(entry.Method), report.Printable(entry.Path), entry.Status, entry.DurationMs, annotations(entry))
		if verbose {
			printDetails(stdout, entry)
		}
	}
}

func annotations(entry mock.Entry) string {
	notes := ""
	if entry.Rule != "" {
		notes += fmt.Sprintf("  rule %q", entry.Rule)
	}
	if entry.Fault != "" {
		notes += fmt.Sprintf("  fault %s", entry.Fault)
	}
	return notes
}

func printDetails(stdout io.Writer, entry mock.Entry) {
	for _, header := range entry.Headers {
		fmt.Fprintf(stdout, "    %s: %q\n", header.Key, header.Value)
	}
	if entry.Body != "" {
		fmt.Fprintf(stdout, "    body (%d bytes): %q\n", entry.BodyBytes, entry.Body)
	}
}

type mockInputs struct {
	sources   []mock.Source
	variables string
	config    mock.Config
}

func workspaceInputs(root, environment string) (mockInputs, error) {
	folder, err := workspace.Open(root)
	if err != nil {
		return mockInputs{}, err
	}
	collection := folder.Collection()
	variables, err := variablesOf(folder, environment)
	if err != nil {
		return mockInputs{}, err
	}
	config, err := mock.LoadConfig(filepath.Join(folder.Root(), mock.ConfigFileName))
	if err != nil {
		return mockInputs{}, err
	}
	config.Files = engine.FolderFiles(folder.Root())
	return mockInputs{sources: agent.MockSources(collection), variables: variables, config: config}, nil
}

func serveMock(root, environment, specLocation string, settings mock.Settings, verbose bool, stdout io.Writer) error {
	inputs := mockInputs{variables: emptyVariables, config: mock.DefaultConfig()}
	if root != "" {
		var err error
		if inputs, err = workspaceInputs(root, environment); err != nil {
			return err
		}
	}
	if specLocation != "" {
		spec, err := loadSpec(specLocation)
		if err != nil {
			return err
		}
		inputs.config.Spec = spec
	}
	inputs.config.Settings = settings
	server, err := mock.Start(inputs.sources, inputs.variables, inputs.config, printEntry(stdout, verbose))
	if err != nil {
		return err
	}
	printRoutes(stdout, server.Routes())
	fmt.Fprintf(stdout, "\nMock server listening on %s. Press Ctrl+C to stop.\n\n", server.Address())

	interrupted, release := interruptContext()
	defer release()
	<-interrupted.Done()
	return server.Stop()
}

func mockCommand(arguments []string, stdout, stderr *os.File) int {
	flags := flag.NewFlagSet("mock", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	environment := flags.String("env", "", "")
	specLocation := flags.String("openapi", "", "")
	port := flags.Int("port", mock.DefaultPort, "")
	var delay, delayMax time.Duration
	timeValue(flags, "delay", &delay, time.Millisecond)
	timeValue(flags, "delay-max", &delayMax, time.Millisecond)
	errorRate := flags.Int("error-rate", 0, "")
	errorStatus := flags.Int("error-status", 0, "")
	cors := flags.Bool("cors", false, "")
	var corsOrigins []string
	flags.Var(repeated(&corsOrigins, missingOrigin), "cors-origin", "")
	verbose := flags.Bool("log", false, "")
	var named workspaceFlag
	named.register(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err == nil {
		positional, err = named.join(positional)
	}
	if err != nil {
		return misuse(stderr, err.Error())
	}
	if len(positional) > 1 {
		return misuse(stderr, "name one workspace folder")
	}
	root := ""
	switch {
	case len(positional) == 1:
		root = positional[0]
	case *specLocation == "":
		root = currentFolder
	}
	settings := mock.Settings{Port: *port, CORS: *cors || len(corsOrigins) > 0, CORSOrigins: corsOrigins, Behavior: mock.Behavior{
		DelayMs:    int(delay / time.Millisecond),
		DelayMaxMs: int(delayMax / time.Millisecond),
		Fault:      mock.Fault{Percent: *errorRate, Kind: mock.FaultStatus, Status: *errorStatus},
	}}
	if err := serveMock(root, *environment, *specLocation, settings, *verbose, stdout); err != nil {
		return misuse(stderr, err.Error())
	}
	return exitPassed
}
