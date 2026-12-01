package agent

import (
	"maps"
	"slices"

	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	ScopeEnvironment = "environment"
	ScopeCollection  = "collection"
	ScopeFolder      = "folder"
)

type WrittenVariables struct {
	Kind  string   `json:"kind"`
	Name  string   `json:"name"`
	Names []string `json:"names"`
}

type HostReach struct {
	Host     string   `json:"host"`
	Requests []string `json:"requests"`
	Local    bool     `json:"local"`
}

type Activity struct {
	Folder    bool               `json:"folder"`
	Changes   []workspace.Change `json:"changes"`
	Authored  []string           `json:"authored"`
	Variables []WrittenVariables `json:"variables"`
	Hosts     []HostReach        `json:"hosts"`
	Reached   map[string]string  `json:"reached"`
}

type variableScope struct {
	key       string
	kind      string
	name      string
	variables string
}

func variableScopes(files workspace.Collection) []variableScope {
	scopes := []variableScope{{key: collectionScope, kind: ScopeCollection, variables: files.Variables}}
	for _, folder := range files.Folders {
		scopes = append(scopes,
			variableScope{key: collectionListOf(folder.Id), kind: ScopeCollection, name: folder.Name, variables: folder.CollectionVariables},
			variableScope{key: folder.Id, kind: ScopeFolder, name: folder.Name, variables: folder.Variables},
		)
	}
	for _, environment := range files.Environments {
		scopes = append(scopes, variableScope{key: environment.Id, kind: ScopeEnvironment, name: environment.Name, variables: environment.Variables})
	}
	return scopes
}

func writtenBy(authors authorship, files workspace.Collection) []WrittenVariables {
	written := []WrittenVariables{}
	for _, scope := range variableScopes(files) {
		if names := writtenNames(scope.variables, authors.variables[scope.key]); len(names) > 0 {
			written = append(written, WrittenVariables{Kind: scope.kind, Name: scope.name, Names: names})
		}
	}
	return written
}

func reachesOf(found survey, reached map[string]string) []HostReach {
	hosts := map[string]bool{}
	for host := range found.hosts {
		hosts[host] = true
	}
	for _, host := range reached {
		hosts[host] = true
	}
	list := make([]HostReach, 0, len(hosts))
	for _, host := range slices.Sorted(maps.Keys(hosts)) {
		list = append(list, HostReach{Host: host, Requests: append([]string{}, slices.Sorted(maps.Keys(found.hosts[host]))...), Local: loopback.IsName(host)})
	}
	return list
}

func hostsOf(addresses []string) map[string]string {
	reached := map[string]string{}
	for _, address := range addresses {
		if host := hostOf(address); host != "" {
			reached[address] = host
		}
	}
	return reached
}

func ReachOf(addresses []string) Activity {
	return Activity{Changes: []workspace.Change{}, Authored: []string{}, Variables: []WrittenVariables{}, Hosts: []HostReach{}, Reached: hostsOf(addresses)}
}

func ActivityOf(folder *workspace.Workspace, addresses []string) (Activity, error) {
	changes, err := folder.Changes()
	if err != nil {
		return Activity{}, err
	}
	requests, err := folder.AgentAuthored()
	if err != nil {
		return Activity{}, err
	}
	variables, err := folder.AgentVariables()
	if err != nil {
		return Activity{}, err
	}
	files := folder.Collection()
	authors := authorship{requests: requests, variables: variables}
	reached := hostsOf(addresses)
	return Activity{
		Folder:    true,
		Changes:   append([]workspace.Change{}, changes...),
		Authored:  append([]string{}, slices.Sorted(maps.Keys(requests))...),
		Variables: writtenBy(authors, files),
		Hosts:     reachesOf(surveyOf(files, authors, nil), reached),
		Reached:   reached,
	}, nil
}
