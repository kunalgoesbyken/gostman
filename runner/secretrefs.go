package runner

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/secrets"
)

type Resolver interface {
	Resolve(ctx context.Context, ref secrets.Ref) (string, error)
}

var secretResolver Resolver

func UseResolver(resolver Resolver) {
	secretResolver = resolver
}

type referenceFlags map[string]struct {
	Enabled *bool        `json:"enabled"`
	Ref     *secrets.Ref `json:"ref"`
}

func environmentReferences(e Environment) (map[string]secrets.Ref, []string, error) {
	plain, err := parseVariables(e.Variables)
	if err != nil {
		return nil, nil, fmt.Errorf("environment %q cannot be used: %w", e.Name, err)
	}
	var flags referenceFlags
	if strings.TrimSpace(e.Meta) != "" {
		if err := json.Unmarshal([]byte(e.Meta), &flags); err != nil {
			return nil, nil, fmt.Errorf("environment %q has unreadable variable settings: %w", e.Name, err)
		}
	}
	found := map[string]secrets.Ref{}
	for name, flag := range flags {
		if flag.Enabled != nil && !*flag.Enabled {
			delete(plain, name)
			continue
		}
		if flag.Ref != nil {
			found[name] = *flag.Ref
		}
	}
	return found, slices.Collect(maps.Keys(plain)), nil
}

func referencedVariables(environments []Environment, folders []Folder, environment Environment, overrides map[string]string) (map[string]secrets.Ref, error) {
	chain, err := environmentChain(environments, folders, environment)
	if err != nil {
		return nil, err
	}
	wanted := map[string]secrets.Ref{}
	for _, link := range chain {
		found, defined, err := environmentReferences(link)
		if err != nil {
			return nil, err
		}
		for _, name := range defined {
			delete(wanted, name)
		}
		maps.Copy(wanted, found)
	}
	for name := range overrides {
		delete(wanted, name)
	}
	return wanted, nil
}

func resolveReferences(ctx context.Context, environments []Environment, folders []Folder, environment Environment, overrides map[string]string) (map[string]string, error) {
	wanted, err := referencedVariables(environments, folders, environment, overrides)
	if err != nil || len(wanted) == 0 {
		return nil, err
	}
	if secretResolver == nil {
		return nil, errors.New("the environment has secret manager references, which this run is not allowed to read: pass --secrets or --secrets-env-file to allow it")
	}
	resolved := make(map[string]string, len(wanted))
	for _, name := range slices.Sorted(maps.Keys(wanted)) {
		value, err := secretResolver.Resolve(ctx, wanted[name])
		if err != nil {
			return nil, fmt.Errorf("variable %q: %w", name, err)
		}
		resolved[name] = value
	}
	return resolved, nil
}

func (s *Session) Resolved() map[string]string {
	return maps.Clone(s.resolved)
}
