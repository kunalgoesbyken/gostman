package tui

import (
	"fmt"
	"maps"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/redact"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	promptTitle     = "Values needed"
	promptMaskRune  = "•"
	promptCancelled = "nothing was sent: a {{?name}} value was not given"
)

type promptOverlay struct {
	asked   []runner.Prompt
	index   int
	input   queryInput
	answers map[string]string
	problem string
	secret  func(string) bool
	check   func(runner.Prompt, map[string]string) (string, error)
	proceed appStep
	done    bool
}

func (a app) givenValue(name string) bool {
	if _, given := a.config.Variables[name]; given {
		return true
	}
	_, answered := a.answers[name]
	return answered
}

func (a app) givenAnswers() map[string]string {
	given := maps.Clone(a.answers)
	maps.DeleteFunc(given, func(_, value string) bool { return value == "" })
	return given
}

func (a app) secretName() func(string) bool {
	marks := agent.SecretMarks(a.stored)
	return func(name string) bool { return marks[name] || redact.IsSensitiveName(name) }
}

func (a app) withPrompts(requests []runner.Request, data map[string]string, proceed appStep) (tea.Model, tea.Cmd) {
	asked := runner.Prompts(requests, func(name string) bool {
		_, inData := data[name]
		return inData || a.givenValue(name)
	})
	if len(asked) == 0 {
		return proceed(a)
	}
	a.overlay = promptOverlay{asked: asked, answers: map[string]string{}, secret: a.secretName(), check: a.session.PromptProblem, proceed: proceed}
	return a, nil
}

func (o promptOverlay) current() runner.Prompt { return o.asked[o.index] }

func (o promptOverlay) update(msg tea.KeyMsg) (overlay, appStep) {
	switch msg.String() {
	case "esc":
		o.done = true
		return o, func(a app) (app, tea.Cmd) {
			a.status = promptCancelled
			return a, nil
		}
	case "enter":
		return o.accept()
	}
	input, edited := o.input.edit(msg)
	if edited {
		o.input, o.problem = input, ""
	}
	return o, nil
}

func (o promptOverlay) accept() (overlay, appStep) {
	prompt := o.current()
	known := maps.Clone(o.answers)
	known[prompt.Name] = o.input.text
	message, err := o.check(prompt, known)
	switch {
	case err != nil:
		o.problem = err.Error()
		return o, nil
	case message != "":
		o.problem = message
		return o, nil
	}
	o.answers[prompt.Name] = o.input.text
	o.input = queryInput{}
	o.index++
	if o.index < len(o.asked) {
		return o, nil
	}
	o.done = true
	answers, proceed := o.answers, o.proceed
	return o, func(a app) (app, tea.Cmd) {
		if a.answers == nil {
			a.answers = map[string]string{}
		}
		maps.Copy(a.answers, answers)
		a.session.Remember(a.givenAnswers())
		return proceed(a)
	}
}

func (o promptOverlay) shown() string {
	if o.secret(o.current().Name) {
		return strings.Repeat(promptMaskRune, len([]rune(o.input.text)))
	}
	return o.input.text
}

func (o promptOverlay) view(width, height int) string {
	inner, _ := panelArea(width, height)
	prompt := o.current()
	title := bold.Render(promptTitle) + dim.Render(fmt.Sprintf("  %d of %d", o.index+1, len(o.asked)))
	rows := []string{title, "", clean(prompt.Name) + ": " + accent.Render(o.shown()) + accent.Render(caret)}
	if o.problem != "" {
		rows = append(rows, "", bad.Render(flat(o.problem)))
	}
	return panelBox(wrapRows(rows, inner), inner)
}

func (o promptOverlay) keys() string {
	return "type the value  enter accept  esc cancel, nothing is sent"
}

func (o promptOverlay) closed() bool { return o.done }
