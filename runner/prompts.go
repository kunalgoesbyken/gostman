package runner

import (
	"encoding/json"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

type Prompt struct {
	Name string
	vars []string
}

type switchedRow struct {
	Enabled *bool `json:"enabled"`
}

type promptVariable struct {
	Key   string          `json:"key"`
	Value json.RawMessage `json:"value"`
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

func promptBody(request Request) string {
	if request.BodyType == engine.BodyForm || request.BodyType == engine.BodyMultipart {
		return enabledRows(request.Body)
	}
	return request.Body
}

func promptTexts(request Request) []string {
	auth, _ := json.Marshal(request.Auth)
	texts := []string{
		request.URL, enabledRows(request.QueryParams), enabledRows(request.Headers), string(auth), promptBody(request), request.GraphqlQuery, request.GraphqlVariables,
		request.GrpcMessage, request.McpArguments, request.SocketMessages, enabledRows(request.Vars),
	}
	for _, folder := range request.Lineage {
		inherited, _ := json.Marshal(folder.Auth)
		texts = append(texts, enabledRows(folder.Headers), string(inherited))
	}
	return texts
}

func Prompts(requests []Request, given func(string) bool) []Prompt {
	var vars []string
	for _, request := range requests {
		vars = append(vars, request.Vars)
	}
	var asked []Prompt
	var seen []string
	for _, request := range requests {
		for _, text := range promptTexts(request) {
			for _, name := range promptsIn(text) {
				if !given(name) && !slices.Contains(seen, name) {
					seen = append(seen, name)
					asked = append(asked, Prompt{Name: name, vars: vars})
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
		var row promptVariable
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

func (p Prompt) Problem(boxed func() (*sandbox.Sandbox, error), answers map[string]string) (string, error) {
	known, err := json.Marshal(answers)
	if err != nil {
		return "", err
	}
	for _, vars := range p.vars {
		rows, related := relatedRows(vars, p.Name)
		if !related {
			continue
		}
		box, err := boxed()
		if err != nil {
			return "", err
		}
		var message string
		if err := box.Call(sandbox.VariableMessage, &message, rows, string(known)); err != nil {
			return "", err
		}
		if message != "" {
			return message, nil
		}
	}
	return "", nil
}

func (s *Session) PromptProblem(prompt Prompt, answers map[string]string) (string, error) {
	return prompt.Problem(func() (*sandbox.Sandbox, error) { return s.state.scripts, nil }, answers)
}
