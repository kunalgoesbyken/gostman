package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

const (
	casesExtension = ".json"
	exitFailure    = 1
	exitUsage      = 2
)

type family func(raw json.RawMessage) (any, error)

var families = map[string]family{}

func register[T any](name string, rule func(T) (any, error)) {
	families[name] = func(raw json.RawMessage) (any, error) {
		var input T
		if err := json.Unmarshal(raw, &input); err != nil {
			return nil, err
		}
		return rule(input)
	}
}

type outcome struct {
	Name   string `json:"name"`
	Result any    `json:"result,omitempty"`
	Error  string `json:"error,omitempty"`
}

func runFamily(name string, handler family, raw json.RawMessage) []outcome {
	var cases []json.RawMessage
	if err := json.Unmarshal(raw, &cases); err != nil {
		return []outcome{{Name: name, Error: err.Error()}}
	}
	outcomes := make([]outcome, 0, len(cases))
	for _, entry := range cases {
		var header struct {
			Name string `json:"name"`
		}
		_ = json.Unmarshal(entry, &header)
		result, err := handler(entry)
		if err != nil {
			outcomes = append(outcomes, outcome{Name: header.Name, Error: err.Error()})
			continue
		}
		outcomes = append(outcomes, outcome{Name: header.Name, Result: result})
	}
	return outcomes
}

func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: shared-rules <cases directory>")
		os.Exit(exitUsage)
	}
	files, err := filepath.Glob(filepath.Join(os.Args[1], "*"+casesExtension))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitFailure)
	}
	sort.Strings(files)
	reply := map[string][]outcome{}
	for _, file := range files {
		name := strings.TrimSuffix(filepath.Base(file), casesExtension)
		handler, known := families[name]
		if !known {
			fmt.Fprintf(os.Stderr, "no Go rule is registered for %s\n", name)
			os.Exit(exitFailure)
		}
		raw, err := os.ReadFile(file)
		if err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(exitFailure)
		}
		reply[name] = runFamily(name, handler, raw)
	}
	if err := json.NewEncoder(os.Stdout).Encode(reply); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(exitFailure)
	}
}
