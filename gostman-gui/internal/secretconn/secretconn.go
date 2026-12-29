package secretconn

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/kunalgoesbyken/gostman/secrets"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/secretstore"
)

const (
	connectionsFileName   = "secret-connections.json"
	connectionSecretScope = "connections"
)

type SecretConnection struct {
	Alias    string            `json:"alias"`
	Kind     string            `json:"kind"`
	Values   map[string]string `json:"values"`
	Stored   []string          `json:"stored,omitempty"`
	Disabled bool              `json:"disabled,omitempty"`
	Color    string            `json:"color,omitempty"`
}

type connectionBook struct {
	mu   sync.Mutex
	path string
}

type connectionRecord struct {
	Kind     string            `json:"kind"`
	Values   map[string]string `json:"values"`
	Disabled bool              `json:"disabled,omitempty"`
	Color    string            `json:"color,omitempty"`
}

var (
	errConnectionOff     = errors.New("turn it on under Secret managers to read from it")
	errUnknownConnection = errors.New("add it under Secret managers")
	errRestricted        = errors.New("this folder is not trusted yet, so secret manager references are not resolved; open the folder menu in the header and choose Trust this folder")
)

var (
	connections = &connectionBook{path: filepath.Join(appdata.Dir, connectionsFileName)}
)

func (b *connectionBook) read() (map[string]connectionRecord, error) {
	records := map[string]connectionRecord{}
	content, err := os.ReadFile(b.path)
	if errors.Is(err, fs.ErrNotExist) || (err == nil && len(content) == 0) {
		return records, nil
	}
	if err != nil {
		return nil, err
	}
	if err := json.Unmarshal(content, &records); err != nil {
		return nil, fmt.Errorf("the secret manager connections file is damaged: %w", err)
	}
	return records, nil
}

func (b *connectionBook) write(records map[string]connectionRecord) error {
	content, err := json.MarshalIndent(records, "", " ")
	if err != nil {
		return err
	}
	return appdata.ReplacePrivateFile(b.path, content)
}

func credentialKey(alias, field string) string {
	return secretstore.Key(connectionSecretScope, alias, field)
}

func (c *Connections) storedCredentials(alias string, record connectionRecord) map[string]string {
	stored := map[string]string{}
	for field := range secrets.SecretFields(record.Kind) {
		if value, found := c.vault.Get(credentialKey(alias, field)); found {
			stored[field] = value
		}
	}
	return stored
}

func unknownConnection(alias string) error {
	return fmt.Errorf("there is no secret manager connection named %q; %w", alias, errUnknownConnection)
}

func (c *Connections) lookupConnection(alias string) (secrets.Connection, error) {
	connections.mu.Lock()
	records, err := connections.read()
	connections.mu.Unlock()
	if err != nil {
		return secrets.Connection{}, err
	}
	record, found := records[alias]
	if !found {
		return secrets.Connection{}, unknownConnection(alias)
	}
	if record.Disabled {
		return secrets.Connection{}, fmt.Errorf("the secret manager connection %q is off; %w", alias, errConnectionOff)
	}
	values := maps.Clone(record.Values)
	maps.Copy(values, c.storedCredentials(alias, record))
	return secrets.Connection{Alias: alias, Kind: record.Kind, Values: values}, nil
}

func (c *Connections) SecretKinds() []secrets.KindInfo {
	return secrets.Kinds()
}

func (c *Connections) PairSecretConnection(kind string) (map[string]string, error) {
	return secrets.Pair(c.core.Context(), kind)
}

func (c *Connections) UnlockSecretConnection(connection SecretConnection, password string) (map[string]string, error) {
	return secrets.Unlock(c.core.Context(), secrets.Connection{Alias: connection.Alias, Kind: connection.Kind, Values: connection.Values}, password)
}

func (c *Connections) SecretConnections() ([]SecretConnection, error) {
	connections.mu.Lock()
	records, err := connections.read()
	connections.mu.Unlock()
	if err != nil {
		return nil, err
	}
	listed := make([]SecretConnection, 0, len(records))
	for _, alias := range slices.Sorted(maps.Keys(records)) {
		record := records[alias]
		stored := slices.Sorted(maps.Keys(c.storedCredentials(alias, record)))
		listed = append(listed, SecretConnection{Alias: alias, Kind: record.Kind, Values: record.Values, Stored: stored, Disabled: record.Disabled, Color: record.Color})
	}
	return listed, nil
}

func splitConnection(connection SecretConnection) (connectionRecord, map[string]string) {
	secretFields := secrets.SecretFields(connection.Kind)
	record := connectionRecord{Kind: connection.Kind, Values: map[string]string{}, Color: strings.TrimSpace(connection.Color)}
	entered := map[string]string{}
	for field, value := range connection.Values {
		switch {
		case secretFields[field] && strings.TrimSpace(value) != "":
			entered[field] = strings.TrimSpace(value)
		case !secretFields[field] && strings.TrimSpace(value) != "":
			record.Values[field] = strings.TrimSpace(value)
		}
	}
	return record, entered
}

func (b *connectionBook) find(alias string) (connectionRecord, bool, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	records, err := b.read()
	record, found := records[alias]
	return record, found, err
}

func (b *connectionBook) edit(change func(records map[string]connectionRecord) error) error {
	b.mu.Lock()
	defer b.mu.Unlock()
	records, err := b.read()
	if err != nil {
		return err
	}
	if err := change(records); err != nil {
		return err
	}
	return b.write(records)
}

func (c *Connections) SaveSecretConnection(connection SecretConnection) error {
	connection.Alias = strings.TrimSpace(connection.Alias)
	existing, isEdit, err := connections.find(connection.Alias)
	if err != nil {
		return err
	}
	if isEdit && existing.Kind != connection.Kind {
		return fmt.Errorf("connection %q is a %s connection; delete it to create one of another kind", connection.Alias, existing.Kind)
	}
	record, entered := splitConnection(connection)
	merged := c.storedCredentials(connection.Alias, record)
	maps.Copy(merged, entered)
	maps.Copy(merged, record.Values)
	if err := secrets.Validate(secrets.Connection{Alias: connection.Alias, Kind: connection.Kind, Values: merged}); err != nil {
		return err
	}
	for field, value := range entered {
		if err := c.vault.Set(credentialKey(connection.Alias, field), value); err != nil {
			return fmt.Errorf("the %s could not be stored: %w", field, err)
		}
	}
	return connections.edit(func(records map[string]connectionRecord) error {
		record.Disabled = records[connection.Alias].Disabled
		records[connection.Alias] = record
		return nil
	})
}

func (c *Connections) SetSecretConnectionEnabled(alias string, enabled bool) error {
	return connections.edit(func(records map[string]connectionRecord) error {
		record, found := records[alias]
		if !found {
			return unknownConnection(alias)
		}
		record.Disabled = !enabled
		records[alias] = record
		return nil
	})
}

func (c *Connections) DeleteSecretConnection(alias string) error {
	record, found, err := connections.find(alias)
	if err != nil || !found {
		return err
	}
	for field := range secrets.SecretFields(record.Kind) {
		if err := c.vault.Remove(credentialKey(alias, field)); err != nil {
			return err
		}
	}
	return connections.edit(func(records map[string]connectionRecord) error {
		delete(records, alias)
		return nil
	})
}

func (c *Connections) resolveReference(reference secrets.Ref) (string, error) {
	if !c.coll.IsTrusted() {
		return "", errRestricted
	}
	return c.resolver.Resolve(c.core.Context(), reference)
}

func (c *Connections) ResolveSecretReferences(references map[string]secrets.Ref) (map[string]string, error) {
	resolved := make(map[string]string, len(references))
	for _, name := range slices.Sorted(maps.Keys(references)) {
		value, err := c.resolveReference(references[name])
		if errors.Is(err, errConnectionOff) {
			continue
		}
		if err != nil {
			return nil, unresolved(name, references[name], err)
		}
		resolved[name] = value
	}
	return resolved, nil
}

func unresolved(name string, reference secrets.Ref, err error) error {
	if errors.Is(err, errUnknownConnection) || errors.Is(err, errRestricted) {
		return fmt.Errorf("variable %q: %w", name, err)
	}
	return fmt.Errorf("variable %q could not be read from %q. While it is unavailable, you can turn the connection off under Secret managers, and variables that use it are then empty. Details: %w", name, reference.Provider, err)
}

func (c *Connections) TestSecretReference(reference secrets.Ref) (int, error) {
	value, err := c.resolveReference(reference)
	return utf8.RuneCountInString(value), err
}

func Forget(vault *secretstore.Store) error {
	if err := connections.forget(); err != nil {
		return err
	}
	return vault.Wipe()
}

func (b *connectionBook) forget() error {
	b.mu.Lock()
	defer b.mu.Unlock()
	return appdata.RemoveIfPresent(b.path)
}

type Connections struct {
	core     *core.Core
	coll     *collection.Collection
	vault    *secretstore.Store
	resolver *secrets.Resolver
}

func New(app *core.Core, coll *collection.Collection, vault *secretstore.Store) *Connections {
	c := &Connections{core: app, coll: coll, vault: vault}
	c.resolver = secrets.NewResolver(c.lookupConnection)
	return c
}
