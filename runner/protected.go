package runner

import (
	"fmt"
	"slices"
	"strings"
)

const allowProtectedFlag = "--allow-protected"

type ProtectedError struct {
	Names []string
}

func (e *ProtectedError) Error() string {
	if len(e.Names) > 1 {
		return fmt.Sprintf("environments %s are protected; pass %s to send requests to them", quotedList(e.Names), allowProtectedFlag)
	}
	return fmt.Sprintf("environment %s is protected; pass %s to send requests to it", quotedList(e.Names), allowProtectedFlag)
}

func quotedList(names []string) string {
	quoted := make([]string, len(names))
	for index, name := range names {
		quoted[index] = fmt.Sprintf("%q", name)
	}
	if len(quoted) > 1 {
		return strings.Join(quoted[:len(quoted)-1], ", ") + " and " + quoted[len(quoted)-1]
	}
	return strings.Join(quoted, "")
}

func (c Collection) isProtected(environment Environment) bool {
	chain, err := c.EnvironmentChain(environment)
	if err != nil {
		chain = []Environment{environment}
	}
	return slices.ContainsFunc(chain, func(link Environment) bool { return link.Protected })
}

func (c Collection) protectedAmong(environments []Environment) []string {
	var names []string
	for _, environment := range environments {
		if c.isProtected(environment) && !slices.Contains(names, environment.Name) {
			names = append(names, environment.Name)
		}
	}
	return names
}

func environmentIDs(environments []Environment) []string {
	ids := make([]string, len(environments))
	for index, environment := range environments {
		ids[index] = environment.ID
	}
	return ids
}

func (s *Session) AllowProtected(allowed bool) {
	s.allowProtected = allowed
}

func (s *Session) refuseProtected(stored Collection, used []Environment) error {
	if s.allowProtected {
		return nil
	}
	if names := stored.protectedAmong(used); len(names) > 0 {
		return &ProtectedError{Names: names}
	}
	return nil
}

func (s *Session) CheckProtected(stored Collection) error {
	used := make([]Environment, 0, len(s.usedEnvironments))
	for _, id := range s.usedEnvironments {
		if environment, found := findEnvironment(stored.Environments, id); found {
			used = append(used, environment)
		}
	}
	return s.refuseProtected(stored, used)
}
