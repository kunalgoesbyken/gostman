package runner

import (
	"fmt"
	"strings"
)

const maxExtendsDepth = 5

func (s environmentScope) offers(child, parent Environment) bool {
	return s.isShared(parent) || (!s.isShared(child) && s.chain[parent.FolderID])
}

func (c Collection) EnvironmentChain(environment Environment) ([]Environment, error) {
	return environmentChain(c.Environments, c.Folders, environment)
}

func environmentChain(environments []Environment, folders []Folder, environment Environment) ([]Environment, error) {
	chain := []Environment{environment}
	seen := map[string]bool{environment.ID: true}
	for current := environment; current.Extends != ""; current = chain[len(chain)-1] {
		parent, found := findEnvironment(environments, current.Extends)
		switch {
		case !found:
			return nil, refusedChain(environment, "it extends an environment that does not exist (id %q)", current.Extends)
		case seen[parent.ID]:
			return nil, refusedChain(environment, "its parents form a cycle (%s)", cycleText(chain, parent))
		case len(chain) > maxExtendsDepth:
			return nil, refusedChain(environment, "it extends more than %d levels of parents, which is too deep", maxExtendsDepth)
		case !newEnvironmentScope(folders, current.FolderID).offers(current, parent):
			return nil, refusedChain(environment, "its parent %q is not available to the same requests as %q", parent.Name, current.Name)
		}
		seen[parent.ID] = true
		chain = append(chain, parent)
	}
	for left, right := 0, len(chain)-1; left < right; left, right = left+1, right-1 {
		chain[left], chain[right] = chain[right], chain[left]
	}
	return chain, nil
}

func refusedChain(environment Environment, reason string, arguments ...any) error {
	return fmt.Errorf("environment %q cannot be used: %s", environment.Name, fmt.Sprintf(reason, arguments...))
}

func cycleText(chain []Environment, closing Environment) string {
	names := make([]string, 0, len(chain)+1)
	for _, link := range chain {
		names = append(names, link.Name)
	}
	return strings.Join(append(names, closing.Name), " extends ")
}
