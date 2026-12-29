package secretstore

import (
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"os"
	"strings"
	"time"

	"gostman-gui/internal/appdata"
)

const CollectionPassphrasePrefix = "network:"

func (v *Store) loadIndex() (map[string]string, error) {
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

func (v *Store) readIndex() map[string]string {
	index, _ := v.loadIndex()
	return index
}

func (v *Store) writeIndex(index map[string]string) error {
	content, err := json.MarshalIndent(index, "", " ")
	if err != nil {
		return err
	}
	return appdata.ReplacePrivateFile(v.path(vaultIndexName), content)
}

func (v *Store) readPending() map[string]int64 {
	pending := map[string]int64{}
	content, err := os.ReadFile(v.path(vaultPendingName))
	if err == nil && json.Unmarshal(content, &pending) != nil {
		return map[string]int64{}
	}
	return pending
}

func (v *Store) writePending(pending map[string]int64) error {
	if len(pending) == 0 {
		return appdata.RemoveIfPresent(v.path(vaultPendingName))
	}
	content, err := json.MarshalIndent(pending, "", " ")
	if err != nil {
		return err
	}
	return appdata.ReplacePrivateFile(v.path(vaultPendingName), content)
}

func (v *Store) Forget(keys []string, now time.Time) error {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	pending := v.readPending()
	until := now.Add(forgetGrace).Unix()
	for _, key := range keys {
		pending[key] = until
	}
	return v.writePending(pending)
}

func (v *Store) unforget(wanted map[string]bool) error {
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

func (v *Store) keepUsed(used map[string]bool) {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	if err := v.unforget(used); err != nil {
		log.Printf("secrets in use could not be taken off the removal list: %v", err)
	}
}

func (v *Store) Sweep(now time.Time) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	var failure error
	var removed []string
	for _, key := range v.dueKeys(now) {
		if !v.stillDue(key, now) {
			continue
		}
		if err := v.removeLocked(key); err != nil {
			failure = errors.Join(failure, err)
			continue
		}
		removed = append(removed, key)
	}
	if len(removed) == 0 {
		return failure
	}
	return errors.Join(failure, v.dropRemoved(removed))
}

func (v *Store) dueKeys(now time.Time) []string {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	var due []string
	for key, until := range v.readPending() {
		if until <= now.Unix() {
			due = append(due, key)
		}
	}
	return due
}

func (v *Store) stillDue(key string, now time.Time) bool {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	until, pending := v.readPending()[key]
	return pending && until <= now.Unix()
}

func (v *Store) dropRemoved(keys []string) error {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	pending := v.readPending()
	index := v.readIndex()
	for _, key := range keys {
		delete(pending, key)
		delete(index, key)
	}
	if err := v.writeIndex(index); err != nil {
		return err
	}
	return v.writePending(pending)
}

func (v *Store) Holds(scope string) bool {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	index, err := v.loadIndex()
	if err != nil {
		return true
	}
	for _, owner := range index {
		owner = strings.TrimPrefix(owner, CollectionPassphrasePrefix)
		if owner == scope || strings.HasPrefix(owner, scope+"/") {
			return true
		}
	}
	return false
}

func (v *Store) Reconcile(scope string, wanted map[string]bool) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	return v.track(scope, wanted, true)
}

func (v *Store) unwanted(scope string, wanted map[string]bool) []string {
	v.ledger.Lock()
	defer v.ledger.Unlock()
	var keys []string
	for key, owner := range v.readIndex() {
		if owner == scope && !wanted[key] {
			keys = append(keys, key)
		}
	}
	return keys
}

func (v *Store) track(scope string, wanted map[string]bool, pruning bool) error {
	var failure error
	var removed []string
	if pruning {
		for _, key := range v.unwanted(scope, wanted) {
			if err := v.removeLocked(key); err != nil {
				failure = errors.Join(failure, err)
				continue
			}
			removed = append(removed, key)
		}
	}
	v.ledger.Lock()
	defer v.ledger.Unlock()
	index := v.readIndex()
	changed := len(removed) > 0
	for _, key := range removed {
		delete(index, key)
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
