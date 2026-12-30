package runner

import (
	"context"
	"encoding/json"
	"strings"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

const (
	selectionName = "selected"
	sourceBody    = "body"
)

type selectionRule struct {
	Name       string `json:"name"`
	Source     string `json:"source"`
	Expression string `json:"expression"`
}

type Choice struct {
	Raw    json.RawMessage
	Found  bool
	Reason string
}

func (c Choice) Text() string {
	return plainText(c.Raw)
}

func (c Choice) JSON() string {
	var text string
	if json.Unmarshal(c.Raw, &text) != nil {
		return string(c.Raw)
	}
	if held := strings.TrimSpace(text); (strings.HasPrefix(held, "{") || strings.HasPrefix(held, "[")) && json.Valid([]byte(held)) {
		return held
	}
	return string(c.Raw)
}

type Selector struct {
	mu       sync.Mutex
	scripts  *sandbox.Sandbox
	response *sandbox.Reused
}

func (s *Session) Selector(response engine.Response) *Selector {
	return &Selector{response: sandbox.Reuse(response)}
}

func (s *Selector) own(ctx context.Context) (*sandbox.Sandbox, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.scripts == nil {
		scripts, err := sandbox.Spare(ctx)
		if err != nil {
			return nil, err
		}
		s.scripts = scripts
	}
	return s.scripts, nil
}

func (s *Selector) Choose(ctx context.Context, path string) (Choice, error) {
	scripts, err := s.own(ctx)
	if err != nil {
		return Choice{}, err
	}
	return choose(ctx, scripts, s.response, path)
}

func (s *Session) Select(response engine.Response, path string) (string, bool, error) {
	choice, err := choose(context.Background(), s.state.scripts, response, path)
	return choice.Text(), choice.Found, err
}

func rooted(path string) string {
	path = strings.TrimSpace(path)
	if strings.HasPrefix(path, ".") || strings.HasPrefix(path, "[") {
		return "$" + path
	}
	return path
}

func choose(ctx context.Context, scripts *sandbox.Sandbox, response any, path string) (Choice, error) {
	rules, err := json.Marshal([]selectionRule{{Name: selectionName, Source: sourceBody, Expression: rooted(path)}})
	if err != nil {
		return Choice{}, err
	}
	var found extraction
	if err := scripts.Within(ctx, sandbox.Extraction, &found, Request{Extractors: string(rules)}, response); err != nil {
		return Choice{}, err
	}
	if raw, ok := found.Writes[scopeSession][selectionName]; ok {
		return Choice{Raw: raw, Found: true}, nil
	}
	choice := Choice{}
	if len(found.Missed) > 0 {
		choice.Reason = found.Missed[0].Reason
	}
	return choice, nil
}
