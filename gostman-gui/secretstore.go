package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/zalando/go-keyring"
)

const (
	keychainService  = "Gostman"
	vaultFileName    = "secrets.enc"
	vaultKeyName     = "secrets.key"
	vaultIndexName   = "secrets-index.json"
	vaultPendingName = "secrets-pending.json"
	forgetGrace      = 30 * 24 * time.Hour
	vaultKeyBytes    = 32
	privateFile      = 0o600
	privateFolder    = 0o700

	fallbackVaultNotice = "The system keychain could not store a secret, so it was saved in an encrypted file in the Gostman data folder instead. The key for that file is stored next to it."
)

var errSecretNotFound = errors.New("the secret is not stored")

type secretVault struct {
	mu         sync.Mutex
	directory  string
	useKeyring bool
	unreadable map[string]bool
	stored     map[string]string
	fellBack   bool
}

type vaultFile struct {
	values map[string]string
	loaded bool
	dirty  bool
}

var vault = &secretVault{directory: appFolder, useKeyring: true, unreadable: map[string]bool{}, stored: map[string]string{}}

func (v *secretVault) path(name string) string {
	return filepath.Join(v.directory, name)
}

func (v *secretVault) get(key string) (string, bool) {
	value, err := v.lookup(key, &vaultFile{})
	return value, err == nil
}

func (v *secretVault) lookup(key string, file *vaultFile) (string, error) {
	v.mu.Lock()
	defer v.mu.Unlock()
	value, err := v.read(key, file)
	if err != nil && !errors.Is(err, errSecretNotFound) {
		v.unreadable[key] = true
	} else {
		delete(v.unreadable, key)
	}
	return value, err
}

func (v *secretVault) read(key string, file *vaultFile) (string, error) {
	var keychainErr error
	if v.useKeyring {
		value, err := keyring.Get(keychainService, key)
		if err == nil {
			v.stored[key] = value
			return value, nil
		}
		delete(v.stored, key)
		if !errors.Is(err, keyring.ErrNotFound) {
			keychainErr = err
		}
	}
	values, err := v.load(file)
	if err != nil {
		return "", err
	}
	if value, found := values[key]; found {
		return value, nil
	}
	if keychainErr != nil {
		return "", keychainErr
	}
	return "", errSecretNotFound
}

func (v *secretVault) present(key string, file *vaultFile) bool {
	_, err := v.read(key, file)
	return err == nil
}

func (v *secretVault) set(key, value string) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	file := &vaultFile{}
	if err := v.store(key, value, file); err != nil {
		return err
	}
	return v.flush(file)
}

func (v *secretVault) store(key, value string, file *vaultFile) error {
	delete(v.unreadable, key)
	if v.useKeyring {
		err := keyring.Set(keychainService, key, value)
		if err == nil {
			v.stored[key] = value
			return v.dropFromFile(key, file)
		}
		delete(v.stored, key)
		v.announceFallback(err)
	}
	values, err := v.load(file)
	if err != nil {
		return err
	}
	values[key] = value
	file.dirty = true
	return nil
}

func (v *secretVault) load(file *vaultFile) (map[string]string, error) {
	if !file.loaded {
		values, err := v.readFile()
		if err != nil {
			return nil, err
		}
		file.values, file.loaded = values, true
	}
	return file.values, nil
}

func (v *secretVault) flush(file *vaultFile) error {
	if !file.dirty {
		return nil
	}
	if err := v.writeFile(file.values); err != nil {
		return err
	}
	file.dirty = false
	return nil
}

func (v *secretVault) announceFallback(cause error) {
	log.Printf("the keychain could not store a secret: %v", cause)
	if v.fellBack {
		return
	}
	v.fellBack = true
	storage.announce(fallbackVaultNotice)
}

func (v *secretVault) remove(key string) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	return v.removeLocked(key)
}

func (v *secretVault) removeLocked(key string) error {
	if v.useKeyring {
		_ = keyring.Delete(keychainService, key)
	}
	delete(v.stored, key)
	file := &vaultFile{}
	if err := v.dropFromFile(key, file); err != nil {
		return err
	}
	return v.flush(file)
}

func (v *secretVault) wipe() error {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.useKeyring {
		_ = keyring.DeleteAll(keychainService)
	}
	clear(v.stored)
	return removeIfPresent(v.path(vaultFileName), v.path(vaultKeyName), v.path(vaultIndexName), v.path(vaultPendingName))
}

func forgetSecrets() error {
	connections.mu.Lock()
	defer connections.mu.Unlock()
	if err := removeIfPresent(connections.path); err != nil {
		return err
	}
	return vault.wipe()
}

func (v *secretVault) dropFromFile(key string, file *vaultFile) error {
	values, err := v.load(file)
	if err != nil {
		return err
	}
	if _, found := values[key]; found {
		delete(values, key)
		file.dirty = true
	}
	return nil
}

func (v *secretVault) vaultKey() ([]byte, error) {
	key, err := os.ReadFile(v.path(vaultKeyName))
	if errors.Is(err, fs.ErrNotExist) {
		return v.createKey()
	}
	if err != nil {
		return nil, err
	}
	if len(key) != vaultKeyBytes {
		return nil, fmt.Errorf("the secrets key file is damaged: it holds %d bytes instead of %d", len(key), vaultKeyBytes)
	}
	return key, nil
}

func (v *secretVault) createKey() ([]byte, error) {
	key := make([]byte, vaultKeyBytes)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	return key, replacePrivateFile(v.path(vaultKeyName), key)
}

func (v *secretVault) cipher() (cipher.AEAD, error) {
	key, err := v.vaultKey()
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func (v *secretVault) readFile() (map[string]string, error) {
	values := map[string]string{}
	sealed, err := os.ReadFile(v.path(vaultFileName))
	if errors.Is(err, fs.ErrNotExist) || (err == nil && len(sealed) == 0) {
		return values, nil
	}
	if err != nil {
		return nil, err
	}
	aead, err := v.cipher()
	if err != nil {
		return nil, err
	}
	if len(sealed) < aead.NonceSize() {
		return nil, fmt.Errorf("the secrets file is damaged")
	}
	nonce, body := sealed[:aead.NonceSize()], sealed[aead.NonceSize():]
	plain, err := aead.Open(nil, nonce, body, nil)
	if err != nil {
		return nil, fmt.Errorf("the secrets file cannot be decrypted: %w", err)
	}
	if err := json.Unmarshal(plain, &values); err != nil {
		return nil, err
	}
	return values, nil
}

func (v *secretVault) writeFile(values map[string]string) error {
	plain, err := json.Marshal(values)
	if err != nil {
		return err
	}
	aead, err := v.cipher()
	if err != nil {
		return err
	}
	nonce := make([]byte, aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return err
	}
	return replacePrivateFile(v.path(vaultFileName), aead.Seal(nonce, nonce, plain, nil))
}

func (v *secretVault) loadIndex() (map[string]string, error) {
	index := map[string]string{}
	content, err := os.ReadFile(v.path(vaultIndexName))
	if errors.Is(err, fs.ErrNotExist) {
		return index, nil
	}
	if err == nil {
		err = json.Unmarshal(content, &index)
	}
	return index, err
}

func (v *secretVault) readIndex() map[string]string {
	index, _ := v.loadIndex()
	return index
}

func (v *secretVault) writeIndex(index map[string]string) error {
	content, err := json.MarshalIndent(index, "", " ")
	if err != nil {
		return err
	}
	return replacePrivateFile(v.path(vaultIndexName), content)
}

func (v *secretVault) readPending() map[string]int64 {
	pending := map[string]int64{}
	content, err := os.ReadFile(v.path(vaultPendingName))
	if err == nil && json.Unmarshal(content, &pending) != nil {
		return map[string]int64{}
	}
	return pending
}

func (v *secretVault) writePending(pending map[string]int64) error {
	if len(pending) == 0 {
		return removeIfPresent(v.path(vaultPendingName))
	}
	content, err := json.MarshalIndent(pending, "", " ")
	if err != nil {
		return err
	}
	return replacePrivateFile(v.path(vaultPendingName), content)
}

func (v *secretVault) forget(keys []string, now time.Time) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	pending := v.readPending()
	until := now.Add(forgetGrace).Unix()
	for _, key := range keys {
		pending[key] = until
	}
	return v.writePending(pending)
}

func (v *secretVault) unforget(wanted map[string]bool) error {
	pending := v.readPending()
	changed := false
	for key := range wanted {
		if _, found := pending[key]; found {
			delete(pending, key)
			changed = true
		}
	}
	if !changed {
		return nil
	}
	return v.writePending(pending)
}

func (v *secretVault) keepUsed(used map[string]bool) {
	v.mu.Lock()
	defer v.mu.Unlock()
	if err := v.unforget(used); err != nil {
		log.Printf("secrets in use could not be taken off the removal list: %v", err)
	}
}

func (v *secretVault) sweep(now time.Time) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	pending := v.readPending()
	index := v.readIndex()
	removed := false
	for key, until := range pending {
		if until > now.Unix() {
			continue
		}
		if err := v.removeLocked(key); err != nil {
			return err
		}
		delete(pending, key)
		delete(index, key)
		removed = true
	}
	if !removed {
		return nil
	}
	if err := v.writeIndex(index); err != nil {
		return err
	}
	return v.writePending(pending)
}

func (v *secretVault) holds(scope string) bool {
	v.mu.Lock()
	defer v.mu.Unlock()
	index, err := v.loadIndex()
	if err != nil {
		return true
	}
	for _, owner := range index {
		owner = strings.TrimPrefix(owner, collectionPassphrasePrefix)
		if owner == scope || strings.HasPrefix(owner, scope+"/") {
			return true
		}
	}
	return false
}

func (v *secretVault) reconcile(scope string, wanted map[string]bool) error {
	return v.track(scope, wanted, true)
}

func (v *secretVault) track(scope string, wanted map[string]bool, pruning bool) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	index := v.readIndex()
	changed := false
	var failure error
	for key, owner := range index {
		if pruning && owner == scope && !wanted[key] {
			if err := v.removeLocked(key); err != nil {
				failure = errors.Join(failure, err)
				continue
			}
			delete(index, key)
			changed = true
		}
	}
	for key := range wanted {
		if index[key] != scope {
			index[key] = scope
			changed = true
		}
	}
	failure = errors.Join(failure, v.unforget(wanted))
	if !changed {
		return failure
	}
	return errors.Join(failure, v.writeIndex(index))
}

func secretKey(scope, environmentId, name string) string {
	return url.PathEscape(scope) + "/" + url.PathEscape(environmentId) + "/" + url.PathEscape(name)
}

type secretFlags map[string]struct {
	Secret  bool  `json:"secret,omitempty"`
	Enabled *bool `json:"enabled,omitempty"`
}

func parseMeta(text string) secretFlags {
	flags := secretFlags{}
	if text == "" {
		return flags
	}
	if err := json.Unmarshal([]byte(text), &flags); err != nil {
		return secretFlags{}
	}
	return flags
}

type orderedPair struct {
	name  string
	value json.RawMessage
}

func readPairs(text string) ([]orderedPair, bool) {
	decoder := json.NewDecoder(bytes.NewReader([]byte(text)))
	if token, err := decoder.Token(); err != nil || token != json.Delim('{') {
		return nil, false
	}
	var pairs []orderedPair
	for decoder.More() {
		token, err := decoder.Token()
		if err != nil {
			return nil, false
		}
		name, isName := token.(string)
		var value json.RawMessage
		if !isName || decoder.Decode(&value) != nil {
			return nil, false
		}
		pairs = append(pairs, orderedPair{name, value})
	}
	return pairs, true
}

func writePairs(pairs []orderedPair) string {
	var out bytes.Buffer
	out.WriteByte('{')
	for i, pair := range pairs {
		if i > 0 {
			out.WriteByte(',')
		}
		name, _ := json.Marshal(pair.name)
		out.Write(name)
		out.WriteByte(':')
		out.Write(pair.value)
	}
	out.WriteByte('}')
	var indented bytes.Buffer
	if err := json.Indent(&indented, out.Bytes(), "", "  "); err != nil {
		return out.String()
	}
	return indented.String()
}

func plainString(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text
	}
	return string(raw)
}

type secretEntry struct {
	environmentId string
	name          string
	value         string
	known         bool
}

func splitSecrets(environments []Environment) ([]Environment, []secretEntry) {
	stripped := make([]Environment, len(environments))
	var entries []secretEntry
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
			entries = append(entries, secretEntry{environmentId: environment.Id, name: pair.name, value: plainString(pair.value), known: true})
		}
		if len(kept) != len(pairs) {
			stripped[i].Variables = writePairs(kept)
		}
		for name, flag := range flags {
			if flag.Secret {
				entries = append(entries, secretEntry{environmentId: environment.Id, name: name})
			}
		}
	}
	return stripped, entries
}

func (v *secretVault) keep(scope string, entries []secretEntry) error {
	wanted := map[string]bool{}
	if err := v.storeChanged(scope, entries, wanted); err != nil {
		return err
	}
	return v.track(scope, wanted, false)
}

func (v *secretVault) storeChanged(scope string, entries []secretEntry, wanted map[string]bool) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	file := &vaultFile{}
	err := v.storeEntries(scope, entries, wanted, file)
	if flushErr := v.flush(file); err == nil {
		err = flushErr
	}
	return err
}

func (v *secretVault) storeEntries(scope string, entries []secretEntry, wanted map[string]bool, file *vaultFile) error {
	for _, entry := range entries {
		key := secretKey(scope, entry.environmentId, entry.name)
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

func (v *secretVault) withoutSecrets(environments []Environment, scope string) ([]Environment, error) {
	stripped, entries := splitSecrets(environments)
	if err := v.keep(scope, entries); err != nil {
		return nil, err
	}
	return stripped, nil
}

func (v *secretVault) withSecrets(environments []Environment, scope string, file *vaultFile) ([]Environment, map[string][]string) {
	filled := make([]Environment, len(environments))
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
			key := secretKey(scope, environment.Id, name)
			used[key] = true
			value, err := v.lookup(key, file)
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
