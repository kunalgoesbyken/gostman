package workspace

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"time"
)

const (
	ledgerLock      = AgentDirectory + "/ledger.lock"
	ledgerLockWait  = 5 * time.Second
	ledgerLockRetry = 10 * time.Millisecond
	ledgerLockStale = 30 * time.Second
)

func (w *Workspace) lockLedgers() (func(), error) {
	if err := w.disk.makeDirectory(AgentDirectory); err != nil {
		return nil, err
	}
	path, err := w.disk.resolve(ledgerLock)
	if err != nil {
		return nil, err
	}
	deadline := time.Now().Add(ledgerLockWait)
	for {
		file, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, filePermissions)
		if err == nil {
			file.Close()
			return func() { os.Remove(path) }, nil
		}
		if !errors.Is(err, fs.ErrExist) && !errors.Is(err, fs.ErrPermission) {
			return nil, err
		}
		if info, statErr := os.Stat(path); statErr == nil && time.Since(info.ModTime()) > ledgerLockStale {
			os.Remove(path)
			continue
		}
		if time.Now().After(deadline) {
			return nil, fmt.Errorf("%s is held by another process, try again", ledgerLock)
		}
		time.Sleep(ledgerLockRetry)
	}
}
