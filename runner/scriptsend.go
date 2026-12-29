package runner

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

const (
	logWarn        = "warn"
	scopeSeparator = "\x00"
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
	texts := s.addressVariables(library)
	scope := strings.Join(texts, scopeSeparator)
	if s.learned.holds(library, scope) {
		s.hosts = s.learned.hosts
		s.libraryValue = s.learned.shared
		return nil
	}
	if err := s.scripts.Call(sandbox.CollectionHosts, &s.hosts, library, texts); err != nil {
		return err
	}
	s.libraryValue = sandbox.Reuse(library)
	s.learned = &hostsMemo{library: library, scope: scope, hosts: s.hosts, shared: s.libraryValue}
	return nil
}

func (s *session) addressVariables(library []Request) []string {
	known := map[string]string{}
	texts := make([]string, len(library))
	for index, request := range library {
		key := request.FolderID + scopeSeparator + request.Vars
		if _, held := known[key]; !held {
			known[key] = s.values.scoped(request, nil).text()
		}
		texts[index] = known[key]
	}
	return texts
}

type refusals struct {
	mu    sync.Mutex
	hosts []string
}

func (r *refusals) add(host string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !slices.Contains(r.hosts, host) {
		r.hosts = append(r.hosts, host)
	}
}

func (r *refusals) logs() []LogLine {
	r.mu.Lock()
	defer r.mu.Unlock()
	lines := make([]LogLine, len(r.hosts))
	for index, host := range r.hosts {
		lines[index] = LogLine{Level: logWarn, Text: hostRefusal(host), At: time.Now().UnixMilli()}
	}
	return lines
}

func hostRefusal(host string) string {
	return fmt.Sprintf("sendRequest to %[1]s was refused: a script may call only localhost and the hosts of requests in this collection. Add a request to %[1]s to the collection to allow it.", host)
}

func (s *session) scripted(refuse func(host string)) *session {
	scoped := *s
	base := s.policy.Permit
	scoped.policy.Permit = func(host string) bool {
		if base != nil && !base(host) {
			return false
		}
		host = strings.ToLower(host)
		if loopback.IsHost(host) || slices.Contains(s.hosts, host) {
			return true
		}
		refuse(host)
		return false
	}
	return &scoped
}

func (s *session) sendFromScript(ctx context.Context, target string, refused *refusals) (string, error) {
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
	var refusedHost string
	response, err := s.scripted(func(host string) { refusedHost = host; refused.add(host) }).transmit(ctx, request)
	if err != nil {
		return "", err
	}
	if response.Error == engine.ErrorBlocked && refusedHost != "" {
		return "", errors.New(hostRefusal(refusedHost))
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

func (s *session) bridge(ctx context.Context, refused *refusals) sandbox.Bridge {
	sent := 0
	return func(target string) (string, error) {
		allowed := s.scripts.Limits().Sends
		if sent >= allowed {
			return "", fmt.Errorf("a script may call sendRequest %d times", allowed)
		}
		sent++
		return s.sendFromScript(ctx, target, refused)
	}
}
