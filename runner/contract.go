package runner

import (
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/runner/sandbox"
)

const (
	ContractKind      = "contract"
	contractNoteLevel = "warn"
)

type contract struct {
	spec   *openapi.Contract
	index  *sandbox.Reused
	scopes sync.Map
}

type operationScope struct {
	key       string
	operation *sandbox.Reused
	root      *sandbox.Reused
}

type operationMatch struct {
	Key  string `json:"key"`
	Note string `json:"note"`
}

func newContract(spec *openapi.Contract) *contract {
	if spec == nil {
		return nil
	}
	return &contract{spec: spec, index: sandbox.Reuse(spec.Index())}
}

func (c *contract) scope(key string) (operationScope, bool) {
	if cached, held := c.scopes.Load(key); held {
		return cached.(operationScope), true
	}
	operation, root, found := c.spec.Operation(key)
	if !found {
		return operationScope{}, false
	}
	scope := operationScope{key: operation.Key, operation: sandbox.Reuse(operation), root: sandbox.Reuse(root)}
	cached, _ := c.scopes.LoadOrStore(key, scope)
	return cached.(operationScope), true
}

func (s *session) checkContract(request Request, outcome *exchange) error {
	if s.contract == nil || outcome.response.Protocol != "" {
		return nil
	}
	var match operationMatch
	if err := s.scripts.Call(sandbox.OperationKey, &match, s.contract.index, request.Method, outcome.response.URL); err != nil {
		return err
	}
	if match.Note != "" {
		outcome.logs = append(outcome.logs, LogLine{Level: contractNoteLevel, Text: match.Note, At: time.Now().UnixMilli()})
	}
	scope, found := s.contract.scope(match.Key)
	if !found {
		return nil
	}
	outcome.operation = scope.key
	var checks []Check
	if err := s.scripts.Call(sandbox.ContractChecks, &checks, scope.operation, scope.root, outcome.response); err != nil {
		return err
	}
	outcome.tests = append(outcome.tests, checks...)
	return nil
}
