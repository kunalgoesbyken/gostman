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
	wanted := map[string]bool{}
	if err := v.storeChanged(scope, entries, wanted); err != nil {
		return err
	}
	return v.track(scope, wanted, false)
}

func (v *Store) storeChanged(scope string, entries []Entry, wanted map[string]bool) error {
	v.mu.Lock()
	defer v.mu.Unlock()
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

func (v *Store) WithSecrets(environments []workspace.Environment, scope string, file *File) ([]workspace.Environment, map[string][]string) {
	filled := make([]workspace.Environment, len(environments))
	gaps := map[string][]string{}
	used := map[string]bool{}
	for i, environment := range environments {
		filled[i] = environment
		flags := parseMeta(environment.Meta)
		pairs, ok := readPairs(environment.Variables)
		if !ok {
			pairs = nil
		}
		present := map[string]bool{}
		for _, pair := range pairs {
			present[pair.name] = true
		}
		added := false
		names := make([]string, 0, len(flags))
		for name := range flags {
			names = append(names, name)
		}
		sort.Strings(names)
		for _, name := range names {
			if !flags[name].Secret || present[name] {
				continue
			}
			key := Key(scope, environment.Id, name)
			used[key] = true
			value, err := v.Lookup(key, file)
			if err != nil {
				gaps[environment.Id] = append(gaps[environment.Id], name)
			}
			encoded, _ := json.Marshal(value)
			pairs = append(pairs, orderedPair{name, encoded})
			added = true
		}
		if added {
			filled[i].Variables = writePairs(pairs)
		}
	}
	v.keepUsed(used)
	return filled, gaps
}
