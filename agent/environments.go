package agent

import (
	"context"
	"errors"
	"maps"
	"slices"

	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type noArguments struct{}

type environmentArguments struct {
	Name string `json:"name"`
}

type environmentLine struct {
	Name      string   `json:"name"`
	Extends   string   `json:"extends,omitempty"`
	Problem   string   `json:"problem,omitempty"`
	Active    bool     `json:"active"`
	Variables []string `json:"variables"`
	Secret    []string `json:"secret,omitempty"`
	Revision  string   `json:"revision,omitempty"`
}

type environmentList struct {
	Active           string            `json:"active"`
	Environments     []environmentLine `json:"environments"`
	SessionVariables []string          `json:"sessionVariables"`
}

func (d *Desk) sessionVariableNames() []string {
	values := d.client.session.Variables()
	names := make([]string, 0, len(values))
	for name := range values {
		names = append(names, name)
	}
	return sorted(names)
}

func (d *Desk) describeEnvironments(stored runner.Collection) environmentList {
	active := d.client.session.Environment()
	list := environmentList{
		Active:           active,
		Environments:     make([]environmentLine, 0, len(stored.Environments)),
		SessionVariables: d.sessionVariableNames(),
	}
	for _, environment := range stored.Environments {
		digest, _ := d.environmentRevision(environment.Name)
		line := environmentLine{
			Revision: digest,
			Name:     environment.Name,
			Active:   environment.Name == active,
		}
		chain, err := stored.EnvironmentChain(environment)
		if err != nil {
			line.Problem = err.Error()
			chain = []runner.Environment{environment}
		}
		if len(chain) > 1 {
			line.Extends = chain[len(chain)-2].Name
		}
		secret := map[string]bool{}
		var names []string
		for _, link := range chain {
			maps.Copy(secret, workspace.SecretNames(link.Meta))
			names = append(names, variableNames(link)...)
		}
		line.Secret = slices.Sorted(maps.Keys(secret))
		line.Variables = slices.Compact(sorted(append(names, line.Secret...)))
		list.Environments = append(list.Environments, line)
	}
	return list
}

func (d *Desk) listEnvironments(_ context.Context, current scene, _ noArguments) (environmentList, error) {
	return d.describeEnvironments(current.stored), nil
}

func (d *Desk) setEnvironment(_ context.Context, current scene, arguments environmentArguments) (environmentList, error) {
	if !hasText(arguments.Name) {
		return environmentList{}, errors.New("Name the environment; list_environments shows the names.")
	}
	if err := d.client.Enter(current.stored, arguments.Name, d.startup); err != nil {
		return environmentList{}, err
	}
	return d.describeEnvironments(current.stored), nil
}
