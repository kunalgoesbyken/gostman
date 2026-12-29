package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"os/signal"
	"slices"
	"strings"

	"golang.org/x/term"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/runner/report"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

const (
	noPromptFlag    = "no-prompt"
	hiddenInputNote = " (input hidden)"
)

var (
	errNoAnswer    = errors.New("no answer was given, so nothing was sent; pass the value with --var name=value, or use --no-prompt to leave the placeholder as written")
	errPromptEnded = errors.New("the prompt was interrupted, so nothing was sent")
)

type promptedName struct {
	name string
	vars []string
}

type variableRow struct {
	Key   string          `json:"key"`
	Value json.RawMessage `json:"value"`
}

type prompter struct {
	in       *os.File
	out      io.Writer
	lines    *bufio.Reader
	isSecret func(string) bool
	box      *sandbox.Sandbox
}

func (i *invocation) fillPrompts(stored runner.Collection, stdout *os.File) error {
	if i.flow != "" || i.monitor.repeating() || !canPrompt(stdout, i.noPrompt) {
		return nil
	}
	session, err := runner.NewSession(i.options.Policy())
	if err != nil {
		return err
	}
	planned, err := session.Planned(stored, i.options)
	if err != nil {
		return err
	}
	requests := make([]runner.Request, len(planned))
	for index, listed := range planned {
		requests[index] = listed.Request
	}
	marks := agent.SecretMarks(stored)
	asker := newPrompter(stdout, func(name string) bool { return marks[name] || i.secrets[name] || redact.IsSensitiveName(name) })
	answers, err := asker.ask(requests, givenIn(i.options.Variables, i.options.DataValues()))
	if err != nil {
		return err
	}
	for name, value := range answers {
		i.options.Variables[name] = value
		if asker.isSecret(name) {
			i.secrets[name] = true
		}
	}
	return nil
}

func givenIn(sources ...map[string]string) func(string) bool {
	return func(name string) bool {
		return slices.ContainsFunc(sources, func(values map[string]string) bool {
			_, given := values[name]
			return given
		})
	}
}

func canPrompt(stdout *os.File, disabled bool) bool {
	return !disabled && isTerminal(os.Stdin) && isTerminal(stdout)
}

func newPrompter(stdout *os.File, isSecret func(string) bool) *prompter {
	return &prompter{in: os.Stdin, out: stdout, lines: bufio.NewReader(os.Stdin), isSecret: isSecret}
}

func promptsIn(text string) []string {
	var names []string
	for _, span := range engine.PlaceholderSpans(text) {
		inner := engine.UnencodedName(strings.TrimSpace(text[span[0]+2 : span[1]-2]))
		if name, prompted := engine.PromptName(inner); prompted {
			names = append(names, name)
		}
	}
	return names
}

type switchedRow struct {
	Enabled *bool `json:"enabled"`
}

func enabledRows(text string) string {
	var rows []json.RawMessage
	if json.Unmarshal([]byte(text), &rows) != nil {
		return text
	}
	var kept []json.RawMessage
	for _, raw := range rows {
		var row switchedRow
		if json.Unmarshal(raw, &row) != nil || row.Enabled == nil || *row.Enabled {
			kept = append(kept, raw)
		}
	}
	encoded, err := json.Marshal(kept)
	if err != nil {
		return text
	}
	return string(encoded)
}

func bodyText(request runner.Request) string {
	if request.BodyType == engine.BodyForm || request.BodyType == engine.BodyMultipart {
		return enabledRows(request.Body)
	}
	return request.Body
}

func promptTexts(request runner.Request) []string {
	auth, _ := json.Marshal(request.Auth)
	texts := []string{
		request.URL, enabledRows(request.QueryParams), enabledRows(request.Headers), string(auth), bodyText(request), request.GraphqlQuery, request.GraphqlVariables,
		request.GrpcMessage, request.McpArguments, request.SocketMessages, enabledRows(request.Vars),
	}
	for _, folder := range request.Lineage {
		inherited, _ := json.Marshal(folder.Auth)
		texts = append(texts, enabledRows(folder.Headers), string(inherited))
	}
	return texts
}

func promptedNames(requests []runner.Request, given func(string) bool) []promptedName {
	var vars []string
	for _, request := range requests {
		vars = append(vars, request.Vars)
	}
	var asked []promptedName
	var seen []string
	for _, request := range requests {
		for _, text := range promptTexts(request) {
			for _, name := range promptsIn(text) {
				if !given(name) && !slices.Contains(seen, name) {
					seen = append(seen, name)
					asked = append(asked, promptedName{name: name, vars: vars})
				}
			}
		}
	}
	return asked
}

func relatedRows(vars, name string) (string, bool) {
	var rows []json.RawMessage
	if json.Unmarshal([]byte(vars), &rows) != nil {
		return "", false
	}
	var related []json.RawMessage
	for _, raw := range rows {
		var row variableRow
		if json.Unmarshal(raw, &row) != nil {
			continue
		}
		var text string
		if json.Unmarshal(row.Value, &text) != nil {
			text = string(row.Value)
		}
		if row.Key == name || slices.Contains(promptsIn(text), name) {
			related = append(related, raw)
		}
	}
	if len(related) == 0 {
		return "", false
	}
	encoded, err := json.Marshal(related)
	return string(encoded), err == nil
}

func (p *prompter) problem(asked promptedName, answers map[string]string) (string, error) {
	known, err := json.Marshal(answers)
	if err != nil {
		return "", err
	}
	for _, vars := range asked.vars {
		rows, related := relatedRows(vars, asked.name)
		if !related {
			continue
		}
		if p.box == nil {
			if p.box, err = sandbox.New(); err != nil {
				return "", err
			}
		}
		var message string
		if err := p.box.Call(sandbox.VariableMessage, &message, rows, string(known)); err != nil {
			return "", err
		}
		if message != "" {
			return message, nil
		}
	}
	return "", nil
}

func (p *prompter) read(hidden bool) (string, error) {
	type reading struct {
		text string
		err  error
	}
	fd := int(p.in.Fd())
	saved, _ := term.GetState(fd)
	done := make(chan reading, 1)
	go func() {
		if hidden {
			typed, err := term.ReadPassword(fd)
			fmt.Fprintln(p.out)
			done <- reading{string(typed), err}
			return
		}
		line, err := p.lines.ReadString('\n')
		done <- reading{strings.TrimRight(line, "\r\n"), err}
	}()
	interrupted := make(chan os.Signal, 1)
	signal.Notify(interrupted, os.Interrupt)
	defer signal.Stop(interrupted)
	select {
	case read := <-done:
		if read.err != nil && (read.text == "" || hidden) {
			return "", errNoAnswer
		}
		return read.text, nil
	case <-interrupted:
		if saved != nil {
			_ = term.Restore(fd, saved)
		}
		fmt.Fprintln(p.out)
		return "", errPromptEnded
	}
}

func (p *prompter) answer(asked promptedName, answers map[string]string) (string, error) {
	hidden := p.isSecret(asked.name)
	label := report.Printable(asked.name)
	if hidden {
		label += hiddenInputNote
	}
	for {
		fmt.Fprintf(p.out, "%s: ", label)
		text, err := p.read(hidden)
		if err != nil {
			return "", err
		}
		message, err := p.problem(asked, withAnswer(answers, asked.name, text))
		if err != nil {
			return "", err
		}
		if message == "" {
			return text, nil
		}
		fmt.Fprintln(p.out, message)
	}
}

func withAnswer(answers map[string]string, name, text string) map[string]string {
	known := maps.Clone(answers)
	known[name] = text
	return known
}

func (p *prompter) ask(requests []runner.Request, given func(string) bool) (map[string]string, error) {
	answers := map[string]string{}
	for _, asked := range promptedNames(requests, given) {
		text, err := p.answer(asked, answers)
		if err != nil {
			return nil, err
		}
		if text != "" {
			answers[asked.name] = text
		}
	}
	return answers, nil
}
