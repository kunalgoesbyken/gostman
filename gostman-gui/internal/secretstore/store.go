package secretstore

import (
	"errors"
	"fmt"
	"log"
	"path/filepath"
	"sync"
	"time"

	"github.com/zalando/go-keyring"
	"gostman-gui/internal/appdata"
)

const (
	keychainService  = "Gostman"
	vaultFileName    = "secrets.enc"
	vaultKeyName     = "secrets.key"
	vaultIndexName   = "secrets-index.json"
	vaultPendingName = "secrets-pending.json"
	forgetGrace      = 30 * 24 * time.Hour
	vaultKeyBytes    = 32

	shadowedKeychainValue = "the old copy of this secret could not be removed from the system keychain and would still be used instead of the new value: %w"

	fallbackVaultNotice = "The system keychain could not store a secret, so it was saved in an encrypted file in the Gostman data folder instead. The key for that file is stored next to it."
)

var errSecretNotFound = errors.New("the secret is not stored")

type Store struct {
	mu         sync.Mutex
	directory  string
	useKeyring bool
	unreadable map[string]bool
	stored     map[string]string
	fellBack   bool
	announce   func(string)
}

type File struct {
	values   map[string]string
	loaded   bool
	dirty    bool
	shadowed []string
}

func New(directory string, announce func(string)) *Store {
	return &Store{directory: directory, announce: announce, useKeyring: true, unreadable: map[string]bool{}, stored: map[string]string{}}
}

func (v *Store) path(name string) string {
	return filepath.Join(v.directory, name)
}

func (v *Store) Get(key string) (string, bool) {
	value, err := v.Lookup(key, &File{})
	return value, err == nil
}

func (v *Store) Lookup(key string, file *File) (string, error) {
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

func (v *Store) read(key string, file *File) (string, error) {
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

func (v *Store) present(key string, file *File) bool {
	_, err := v.read(key, file)
	return err == nil
}

func (v *Store) Set(key, value string) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	file := &File{}
	if err := v.store(key, value, file); err != nil {
		return err
	}
	return v.flush(file)
}

func (v *Store) store(key, value string, file *File) error {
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
	file.shadowed = append(file.shadowed, key)
	return nil
}

func (v *Store) load(file *File) (map[string]string, error) {
	if !file.loaded {
		values, err := v.readFile()
		if err != nil {
			return nil, err
		}
		file.values, file.loaded = values, true
	}
	return file.values, nil
}

func (v *Store) flush(file *File) error {
	if !file.dirty {
		return nil
	}
	if err := v.writeFile(file.values); err != nil {
		return err
	}
	file.dirty = false
	return v.evictShadowed(file)
}

func (v *Store) evictShadowed(file *File) error {
	if !v.useKeyring {
		return nil
	}
	var failures []error
	for _, key := range file.shadowed {
		if err := evictFromKeychain(key); err != nil {
			failures = append(failures, err)
		}
	}
	file.shadowed = nil
	return errors.Join(failures...)
}

func evictFromKeychain(key string) error {
	err := keyring.Delete(keychainService, key)
	if err == nil || errors.Is(err, keyring.ErrNotFound) {
		return nil
	}
	if _, readable := keyring.Get(keychainService, key); readable != nil {
		return nil
	}
	return fmt.Errorf(shadowedKeychainValue, err)
}

func (v *Store) announceFallback(cause error) {
	log.Printf("the keychain could not store a secret: %v", cause)
	if v.fellBack {
		return
	}
	v.fellBack = true
	v.announce(fallbackVaultNotice)
}

func (v *Store) Remove(key string) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	return v.removeLocked(key)
}

func (v *Store) removeLocked(key string) error {
	if v.useKeyring {
		_ = keyring.Delete(keychainService, key)
	}
	delete(v.stored, key)
	file := &File{}
	if err := v.dropFromFile(key, file); err != nil {
		return err
	}
	return v.flush(file)
}

func (v *Store) Wipe() error {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.useKeyring {
		_ = keyring.DeleteAll(keychainService)
	}
	clear(v.stored)
	return appdata.RemoveIfPresent(v.path(vaultFileName), v.path(vaultKeyName), v.path(vaultIndexName), v.path(vaultPendingName))
}

func (v *Store) dropFromFile(key string, file *File) error {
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
