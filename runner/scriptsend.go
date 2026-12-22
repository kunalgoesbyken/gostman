package runner

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

type hostsMemo struct {
	library []Request
	scope   string
	hosts   []string
	shared  *sandbox.Reused
}

func (m *hostsMemo) holds(library []Request, scope string) bool {
	return m != nil && m.scope == scope && len(m.library) == len(library) && (len(library) == 0 || &m.library[0] == &library[0])
}

func (s *session) learn(library []Request) error {
	s.library = library
	scope := s.values.known().text()
	if s.learned.holds(library, scope) {
		s.hosts = s.learned.hosts
		s.libraryValue = s.learned.shared
		return nil
	}
	if err := s.scripts.Call(sandbox.CollectionHosts, &s.hosts, library, scope); err != nil {
		return err
	}
	s.libraryValue = sandbox.Reuse(library)
	s.learned = &hostsMemo{library: library, scope: scope, hosts: s.hosts, shared: s.libraryValue}
	return nil
}

func (s *session) scripted() *session {
	scoped := *s
	base := s.policy.Permit
	scoped.policy.Permit = func(host string) bool {
		if base != nil && !base(host) {
			return false
		}
		return loopback.IsHost(host) || slices.Contains(s.hosts, strings.ToLower(host))
	}
	return &scoped
}

func (s *session) sendFromScript(ctx context.Context, target string) (string, error) {
	var request Request
	if err := s.scripts.Call(sandbox.ScriptedRequest, &request, json.RawMessage(target), s.libraryValue); err != nil {
		return "", err
	}
	limits := s.scripts.Limits()
	if request.Options.TimeoutMs <= 0 {
		request.Options.TimeoutMs = int(limits.SendTimeout.Milliseconds())
	}
	ctx, cancel := context.WithTimeout(ctx, limits.SendTimeout)
	defer cancel()
	response, err := s.scripted().transmit(ctx, request)
	if err != nil {
		return "", err
	}
	if response.Error != "" {
		return "", errors.New(response.Body)
	}
	if response.Incomplete != nil {
		return "", errors.New(response.Incomplete.Text)
	}
	described, err := s.subject(sandbox.ResponseSubject, response)
	return string(described), err
}

func (s *session) bridge(ctx context.Context) sandbox.Bridge {
	sent := 0
	return func(target string) (string, error) {
		allowed := s.scripts.Limits().Sends
		if sent >= allowed {
			return "", fmt.Errorf("a script may call sendRequest %d times", allowed)
		}
		sent++
		return s.sendFromScript(ctx, target)
	}
}
