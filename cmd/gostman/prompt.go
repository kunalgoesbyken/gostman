package main

import (
	"bufio"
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

func (p *prompter) sandbox() (*sandbox.Sandbox, error) {
	if p.box == nil {
		box, err := sandbox.New()
		if err != nil {
			return nil, err
		}
		p.box = box
	}
	return p.box, nil
}

func (p *prompter) problem(asked runner.Prompt, answers map[string]string) (string, error) {
	return asked.Problem(p.sandbox, answers)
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

func (p *prompter) answer(asked runner.Prompt, answers map[string]string) (string, error) {
	hidden := p.isSecret(asked.Name)
	label := report.Printable(asked.Name)
	if hidden {
		label += hiddenInputNote
	}
	for {
		fmt.Fprintf(p.out, "%s: ", label)
		text, err := p.read(hidden)
		if err != nil {
			return "", err
		}
		message, err := p.problem(asked, withAnswer(answers, asked.Name, text))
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
	for _, asked := range runner.Prompts(requests, given) {
		text, err := p.answer(asked, answers)
		if err != nil {
			return nil, err
		}
		if text != "" {
			answers[asked.Name] = text
		}
	}
	return answers, nil
}
