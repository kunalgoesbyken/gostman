package versioncheck

import (
	"os"
	"time"
)

type fingerprint struct {
	size     int64
	modified time.Time
}

func fingerprintOf(path string) (fingerprint, bool) {
	info, err := os.Stat(path)
	if err != nil {
		return fingerprint{}, false
	}
	return fingerprint{size: info.Size(), modified: info.ModTime()}, true
}

func WatchExecutable() func() bool {
	path, err := os.Executable()
	if err != nil {
		return func() bool { return false }
	}
	return Watch(path)
}

func (f fingerprint) differs(other fingerprint) bool {
	return f.size != other.size || !f.modified.Equal(other.modified)
}

func Watch(path string) func() bool {
	started, known := fingerprintOf(path)
	return func() bool {
		now, readable := fingerprintOf(path)
		return known && readable && started.differs(now)
	}
}
