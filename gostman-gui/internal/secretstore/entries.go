package secretstore

import (
	"encoding/json"
	"fmt"
	"sort"

	"github.com/kunalgoesbyken/gostman/workspace"
)

type Entry struct {
	environmentId string
	name          string
	value         string
	known         bool
}

func Split(environments []workspace.Environment) ([]workspace.Environment, []Entry) {
	stripped := make([]workspace.Environment, len(environments))
	var entries []Entry
	for i, environment := range environments {
		stripped[i] = environment
		secret := workspace.SecretNames(environment.Meta)
		pairs, err := workspace.ParseVariableEntries(environment.Variables)
		if err != nil {
			continue
		}
		kept := make([]workspace.VariableEntry, 0, len(pairs))
		for _, pair := range pairs {
			if !secret[pair.Name] {
				kept = append(kept, pair)
				continue
			}
			entries = append(entries, Entry{environmentId: environment.Id, name: pair.Name, value: plainString(pair.Raw), known: true})
		}
		if len(kept) != len(pairs) {
			stripped[i].Variables = writePairs(kept)
		}
		for name := range secret {
			entries = append(entries, Entry{environmentId: environment.Id, name: name})
		}
	}
	return stripped, entries
}

func (v *Store) Keep(scope string, entries []Entry) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	wanted := map[string]bool{}
	if err := v.storeChanged(scope, entries, wanted); err != nil {
		return err
	}
	return v.track(scope, wanted, false)
}

func (v *Store) storeChanged(scope string, entries []Entry, wanted map[string]bool) error {
	file := &File{}
	err := v.storeEntries(scope, entries, wanted, file)
	if flushErr := v.flush(file); err == nil {
		err = flushErr
	}
	return err
}

func (v *Store) storeEntries(scope string, entries []Entry, wanted map[string]bool, file *File) error {
	for _, entry := range entries {
		key := Key(scope, entry.environmentId, entry.name)
		wanted[key] = true
		if !entry.known || (entry.value == "" && v.unreadable[key]) {
			continue
		}
		if stored, found := v.stored[key]; found && stored == entry.value {
			continue
		}
		if entry.value == "" && !v.present(key, file) {
			continue
		}
		if err := v.store(key, entry.value, file); err != nil {
			return fmt.Errorf("secret %q could not be stored: %w", entry.name, err)
		}
	}
	return nil
}

func (v *Store) WithoutSecrets(environments []workspace.Environment, scope string) ([]workspace.Environment, error) {
	stripped, entries := Split(environments)
	if err := v.Keep(scope, entries); err != nil {
		return nil, err
	}
	return stripped, nil
}

type missingSecrets struct {
	pairs []workspace.VariableEntry
	names []string
}

func absentSecrets(environment workspace.Environment) missingSecrets {
	secret := workspace.SecretNames(environment.Meta)
	pairs, err := workspace.ParseVariableEntries(environment.Variables)
	if err != nil {
		pairs = nil
	}
	present := map[string]bool{}
	for _, pair := range pairs {
		present[pair.Name] = true
	}
	names := make([]string, 0, len(secret))
	for name := range secret {
		if !present[name] {
			names = append(names, name)
		}
	}
	sort.Strings(names)
	return missingSecrets{pairs: pairs, names: names}
}

func (v *Store) WithSecrets(environments []workspace.Environment, scope string, file *File) ([]workspace.Environment, map[string][]string) {
	filled := make([]workspace.Environment, len(environments))
	gaps := map[string][]string{}
	used := map[string]bool{}
	absent := make([]missingSecrets, len(environments))
	for i, environment := range environments {
		absent[i] = absentSecrets(environment)
		for _, name := range absent[i].names {
			used[Key(scope, environment.Id, name)] = true
		}
	}
	v.keepUsed(used)
	for i, environment := range environments {
		filled[i] = environment
		pairs := absent[i].pairs
		for _, name := range absent[i].names {
			value, err := v.Lookup(Key(scope, environment.Id, name), file)
			if err != nil {
				gaps[environment.Id] = append(gaps[environment.Id], name)
			}
			encoded, _ := json.Marshal(value)
			pairs = append(pairs, workspace.VariableEntry{Name: name, Raw: encoded})
		}
		if len(absent[i].names) > 0 {
			filled[i].Variables = writePairs(pairs)
		}
	}
	return filled, gaps
}
