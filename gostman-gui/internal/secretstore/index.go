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
	v.mu.Lock()
	defer v.mu.Unlock()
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
	v.mu.Lock()
	defer v.mu.Unlock()
	if err := v.unforget(used); err != nil {
		log.Printf("secrets in use could not be taken off the removal list: %v", err)
	}
}

func (v *Store) Sweep(now time.Time) error {
	v.mu.Lock()
	defer v.mu.Unlock()
	pending := v.readPending()
	index := v.readIndex()
	removed := false
	var failure error
	for key, until := range pending {
		if until > now.Unix() {
			continue
		}
		if err := v.removeLocked(key); err != nil {
			failure = errors.Join(failure, err)
			continue
		}
		delete(pending, key)
		delete(index, key)
		removed = true
	}
	if !removed {
		return failure
	}
	if err := v.writeIndex(index); err != nil {
		return errors.Join(failure, err)
	}
	return errors.Join(failure, v.writePending(pending))
}

func (v *Store) Holds(scope string) bool {
	v.mu.Lock()
	defer v.mu.Unlock()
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
	return v.track(scope, wanted, true)
}

func (v *Store) track(scope string, wanted map[string]bool, pruning bool) error {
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
