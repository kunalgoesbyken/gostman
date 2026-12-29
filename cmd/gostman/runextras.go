package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	missingRequest = "name a request"
	missingHost    = "name a host"
	missingOrigin  = "name an origin such as https://app.example.com"
)

type repeatableFlag struct {
	values  *[]string
	missing string
}

func repeated(values *[]string, missing string) *repeatableFlag {
	return &repeatableFlag{values: values, missing: missing}
}

func (r *repeatableFlag) String() string {
	if r == nil || r.values == nil {
		return ""
	}
	return strings.Join(*r.values, ",")
}

func (r *repeatableFlag) Set(value string) error {
	if strings.TrimSpace(value) == "" {
		return errors.New(r.missing)
	}
	*r.values = append(*r.values, value)
	return nil
}

type tagFlag []string

func (t *tagFlag) String() string {
	return strings.Join(*t, ",")
}

func (t *tagFlag) Set(value string) error {
	tags := workspace.NormalizeTags(strings.Split(value, ","))
	if len(tags) == 0 {
		return errors.New("name a tag")
	}
	*t = workspace.NormalizeTags(append(*t, tags...))
	return nil
}

type rowFlag []int

func (r *rowFlag) String() string {
	numbers := make([]string, len(*r))
	for index, row := range *r {
		numbers[index] = strconv.Itoa(row)
	}
	return strings.Join(numbers, ",")
}

func (r *rowFlag) Set(value string) error {
	for part := range strings.SplitSeq(value, ",") {
		row, err := strconv.Atoi(strings.TrimSpace(part))
		if err != nil || row < 1 {
			return errors.New("give row numbers from 1, such as 3 or 3,7")
		}
		*r = append(*r, row)
	}
	slices.Sort(*r)
	*r = slices.Compact(*r)
	return nil
}

type runExtras struct {
	dataFile      string
	envFile       string
	streamTimeout time.Duration
}

func (e *runExtras) registerRows(flags *flag.FlagSet, options *runner.Options) {
	flags.StringVar(&e.dataFile, "data", "", "")
	flags.IntVar(&options.Iterations, "iterations", 0, "")
	flags.Var((*rowFlag)(&options.Rows), "row", "")
	flags.StringVar(&options.RowLabel, "row-label", "", "")
	flags.Var((*tagFlag)(&options.Tags), "tags", "")
	flags.Var((*tagFlag)(&options.ExcludeTags), "exclude-tags", "")
}

func (e *runExtras) register(flags *flag.FlagSet, options *runner.Options) {
	e.registerRows(flags, options)
	flags.IntVar(&options.Parallel, "parallel", 0, "")
	timeValue(flags, "stream-timeout", &e.streamTimeout, time.Second)
	flags.StringVar(&e.envFile, "env-file", "", "")
	flags.Var(repeated(&options.Only, missingRequest), "only", "")
}

func (e runExtras) validate(options runner.Options) error {
	if options.Iterations < 0 || options.Parallel < 0 {
		return errors.New("--iterations and --parallel take a number, zero or more")
	}
	return nil
}

func (e runExtras) loadData(options *runner.Options) error {
	if e.dataFile == "" {
		return nil
	}
	rows, err := datafile.Load(e.dataFile)
	if err != nil {
		return err
	}
	options.Data = rows
	return nil
}

func (e runExtras) apply(options *runner.Options, capture bool, secrets map[string]bool) error {
	if err := e.loadData(options); err != nil {
		return err
	}
	if err := mergeSecretEnvFile(e.envFile, options.Variables, secrets); err != nil {
		return err
	}
	options.Capture = capture
	options.StreamTimeout = e.streamTimeout
	return nil
}

func shortDataNotice(options runner.Options) string {
	if rows := len(options.Data); rows > 0 && options.Iterations > rows {
		return fmt.Sprintf("--iterations %d asks for more iterations than the data file has rows, so the run has %d, one per row", options.Iterations, rows)
	}
	return ""
}

func warnShortData(stderr io.Writer, options runner.Options) {
	if notice := shortDataNotice(options); notice != "" {
		fmt.Fprintf(stderr, "warning: %s\n", notice)
	}
}

func unquote(value string) string {
	if len(value) >= 2 && (value[0] == '"' || value[0] == '\'') && value[len(value)-1] == value[0] {
		return value[1 : len(value)-1]
	}
	if cut := strings.Index(value, " #"); cut >= 0 {
		return strings.TrimSpace(value[:cut])
	}
	return value
}

func mergeEnvFile(path string, variables map[string]string) ([]string, error) {
	if path == "" {
		return nil, nil
	}
	values, err := readEnvFile(path)
	if err != nil {
		return nil, err
	}
	var merged []string
	for name, value := range values {
		if _, taken := variables[name]; !taken {
			variables[name] = value
			merged = append(merged, name)
		}
	}
	return merged, nil
}

func mergeSecretEnvFile(path string, variables map[string]string, secrets map[string]bool) error {
	merged, err := mergeEnvFile(path, variables)
	for _, name := range merged {
		secrets[name] = true
	}
	return err
}

func readEnvFile(path string) (map[string]string, error) {
	content, err := datafile.ReadText(path)
	if err != nil {
		return nil, fmt.Errorf("cannot read the env file: %w", err)
	}
	if strings.HasPrefix(strings.TrimSpace(string(content)), "{") {
		if values, err := importer.PostmanEnvironmentValues(filepath.Base(path), string(content)); err == nil {
			return values, nil
		}
	}
	values := map[string]string{}
	for _, text := range strings.Split(string(content), "\n") {
		line := strings.TrimSpace(text)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimSpace(strings.TrimPrefix(line, "export "))
		name, value, found := strings.Cut(line, "=")
		name = strings.TrimSpace(name)
		if !found || name == "" {
			return nil, fmt.Errorf("%s: write each line as KEY=value", path)
		}
		values[name] = unquote(strings.TrimSpace(value))
	}
	return values, nil
}
