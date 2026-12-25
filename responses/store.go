package responses

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/atomicfile"
)

const (
	recordSuffix  = ".json"
	folderPerm    = 0o700
	filePerm      = 0o600
	largestRecord = 256 << 20
	leftoverAge   = time.Hour
	writePattern  = ".write-*.tmp"
)

type Store struct {
	Dir string
}

func (s Store) path(id string) (string, error) {
	if !ValidID(id) {
		return "", fmt.Errorf("%q is not a kept response id", id)
	}
	return filepath.Join(s.Dir, id+recordSuffix), nil
}

func (s Store) IDs() ([]string, error) {
	entries, err := os.ReadDir(s.Dir)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var ids []string
	for _, entry := range entries {
		id, isRecord := strings.CutSuffix(entry.Name(), recordSuffix)
		if isRecord && entry.Type().IsRegular() && ValidID(id) {
			ids = append(ids, id)
		}
	}
	slices.Sort(ids)
	return ids, nil
}

func (s Store) Write(record Record) error {
	path, err := s.path(record.ID)
	if err != nil {
		return err
	}
	data, err := json.Marshal(record)
	if err != nil {
		return err
	}
	return WriteAtomically(path, data)
}

func WriteAtomically(path string, data []byte) error {
	return atomicfile.Write(path, data, atomicfile.Options{Mode: filePerm, Folder: folderPerm, Pattern: writePattern})
}

func (s Store) Read(id string) (Record, error) {
	path, err := s.path(id)
	if err != nil {
		return Record{}, err
	}
	file, err := os.Open(path)
	if err != nil {
		return Record{}, err
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, largestRecord+1))
	if err != nil {
		return Record{}, err
	}
	if len(data) > largestRecord {
		return Record{}, fmt.Errorf("the kept response %s is larger than %d bytes", id, largestRecord)
	}
	var record Record
	if err := json.Unmarshal(data, &record); err != nil {
		return Record{}, err
	}
	if record.ID != id {
		return Record{}, fmt.Errorf("the kept response %s names another id", id)
	}
	return record, nil
}

func (s Store) Delete(ids ...string) error {
	var failures []error
	for _, id := range ids {
		path, err := s.path(id)
		if err != nil {
			failures = append(failures, err)
			continue
		}
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			failures = append(failures, err)
		}
	}
	return errors.Join(failures...)
}

func (s Store) Prune(kept []string, before time.Time) error {
	ids, err := s.IDs()
	if err != nil {
		return err
	}
	keep := make(map[string]bool, len(kept))
	for _, id := range kept {
		keep[id] = true
	}
	var dropped []string
	for _, id := range ids {
		if !keep[id] && s.writtenBefore(id, before) {
			dropped = append(dropped, id)
		}
	}
	s.dropLeftovers()
	return s.Delete(dropped...)
}

func (s Store) writtenBefore(id string, before time.Time) bool {
	path, err := s.path(id)
	if err != nil {
		return false
	}
	info, err := os.Stat(path)
	return err == nil && info.ModTime().Before(before)
}

func (s Store) dropLeftovers() {
	partials, _ := filepath.Glob(filepath.Join(s.Dir, writePattern))
	for _, partial := range partials {
		if info, err := os.Stat(partial); err == nil && time.Since(info.ModTime()) > leftoverAge {
			os.Remove(partial)
		}
	}
}

func readLimits(archive string) Limits {
	var limits Limits
	if data, err := os.ReadFile(filepath.Join(archive, limitsName)); err == nil {
		_ = json.Unmarshal(data, &limits)
	}
	return limits
}

func ReadLimits(archive string) Limits {
	return readLimits(archive).orDefaults()
}

func HistoryEntries(archive string) int {
	limits := readLimits(archive)
	if limits.PerRequest <= 0 || limits.Total <= 0 {
		return Defaults.HistoryEntries
	}
	return max(limits.Total/limits.PerRequest, 1)
}

func SaveLimits(archive string, limits Limits) error {
	limits = limits.orDefaults()
	if ReadLimits(archive) == limits {
		if _, err := os.Stat(filepath.Join(archive, limitsName)); err == nil {
			return nil
		}
	}
	data, err := json.Marshal(limits)
	if err != nil {
		return err
	}
	return WriteAtomically(filepath.Join(archive, limitsName), data)
}
