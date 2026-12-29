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
		flags := parseMeta(environment.Meta)
		pairs, ok := readPairs(environment.Variables)
		if !ok {
			continue
		}
		kept := make([]orderedPair, 0, len(pairs))
		for _, pair := range pairs {
			if !flags[pair.name].Secret {
				kept = append(kept, pair)
				continue
			}
			entries = append(entries, Entry{environmentId: environment.Id, name: pair.name, value: plainString(pair.value), known: true})
		}
		if len(kept) != len(pairs) {
			stripped[i].Variables = writePairs(kept)
		}
		for name, flag := range flags {
			if flag.Secret {
				entries = append(entries, Entry{environmentId: environment.Id, name: name})
			}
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
	pairs []orderedPair
	names []string
}

func absentSecrets(environment workspace.Environment) missingSecrets {
	flags := parseMeta(environment.Meta)
	pairs, ok := readPairs(environment.Variables)
	if !ok {
		pairs = nil
	}
	present := map[string]bool{}
	for _, pair := range pairs {
		present[pair.name] = true
	}
	names := make([]string, 0, len(flags))
	for name, flag := range flags {
		if flag.Secret && !present[name] {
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
			pairs = append(pairs, orderedPair{name, encoded})
		}
		if len(absent[i].names) > 0 {
			filled[i].Variables = writePairs(pairs)
		}
	}
	return filled, gaps
}
