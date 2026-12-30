package appdata

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"strconv"

	"github.com/kunalgoesbyken/gostman/datafile"
)

const (
	corruptSuffix = ".corrupt"
	emptySection  = "[]"
	nullSection   = "null"

	setAsideNotice    = "The saved %s could not be read, so it was set aside as %s and Gostman started without it."
	droppedNotice     = "%d saved entries of the %s could not be read and were left out."
	droppedNoticeKept = "%d saved entries of the %s could not be read and were left out. The original file was kept as %s."
)

var (
	sectionsSplit bool
	utf8BOM       = []byte(datafile.ByteOrderMark)
)

type Sections struct{}

type carriedSections struct {
	History json.RawMessage `json:"history"`
	Cookies json.RawMessage `json:"cookies"`
}

type section struct {
	key     string
	path    string
	durable bool
	carried func(carriedSections) json.RawMessage
}

var sections = []section{historySection, cookiesSection}

func (c carriedSections) listed() bool {
	return len(c.History) > 0 || len(c.Cookies) > 0
}

func holdsSection(raw json.RawMessage) bool {
	return len(raw) > 0 && !bytes.Equal(raw, []byte("null"))
}

func (s section) label() string {
	return s.key + " file"
}

func (s section) read() []byte {
	content, err := os.ReadFile(s.path)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		log.Printf("the %s could not be read: %v", s.label(), err)
	}
	return bytes.TrimSpace(bytes.TrimPrefix(content, utf8BOM))
}

func (s section) setAside() {
	aside, err := SetAside(s.path)
	if err != nil {
		if !errors.Is(err, fs.ErrNotExist) {
			log.Printf("the damaged %s was not set aside: %v", s.label(), err)
		}
		return
	}
	Announce(fmt.Sprintf(setAsideNotice, s.key, aside))
}

func (s section) reportDropped(dropped int, original []byte, fromFile bool) {
	log.Printf("%d entries of the %s were not loaded", dropped, s.label())
	if !fromFile {
		Announce(fmt.Sprintf(droppedNotice, dropped, s.key))
		return
	}
	aside, err := keepCopy(s.path, original)
	if err != nil {
		log.Printf("the original %s was not kept: %v", s.label(), err)
		aside = s.path
	}
	Announce(fmt.Sprintf(droppedNoticeKept, dropped, s.key, aside))
}

func (s section) write(content []byte, durable bool) error {
	return writeAtomic(s.path, s.label(), content, durable)
}

func (s section) document() json.RawMessage {
	raw := s.read()
	var items []json.RawMessage
	if json.Unmarshal(raw, &items) != nil || items == nil {
		return noDocument(s)
	}
	return raw
}

func noDocument(section) json.RawMessage {
	return json.RawMessage(emptySection)
}

type storedData struct {
	SavedData
	History json.RawMessage `json:"history,omitempty"`
	Cookies json.RawMessage `json:"cookies,omitempty"`
}

func (s storedData) carried() carriedSections {
	return carriedSections{History: s.History, Cookies: s.Cookies}
}

func readDataFile() ([]byte, error) {
	file, err := os.ReadFile(jsonfilePath)
	if errors.Is(err, fs.ErrNotExist) || (err == nil && len(file) == 0) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("failed to read data file: %w", err)
	}
	return file, nil
}

func decodeDataFile(file []byte, into any) error {
	file = bytes.TrimPrefix(file, utf8BOM)
	if len(file) == 0 {
		return nil
	}
	if err := json.Unmarshal(file, into); err != nil {
		return fmt.Errorf("data file is corrupted: %w", err)
	}
	return nil
}

func readInto(into any) error {
	file, err := readDataFile()
	if err != nil {
		return err
	}
	return decodeDataFile(file, into)
}

func readStored() (storedData, error) {
	var stored storedData
	err := readInto(&stored)
	return stored, err
}

func readSettings() (Settings, error) {
	var document struct {
		Settings Settings `json:"settings"`
	}
	err := readInto(&document)
	return document.Settings, err
}

func loadSection[T any](s section, stored storedData) []T {
	raw := s.carried(stored.carried())
	fromFile := !holdsSection(raw)
	if fromFile {
		raw = s.read()
	}
	if len(raw) == 0 {
		return nil
	}
	var elements []json.RawMessage
	if err := json.Unmarshal(raw, &elements); err != nil {
		log.Printf("the %s was not loaded: %v", s.label(), err)
		if fromFile {
			s.setAside()
		}
		return nil
	}
	if elements == nil {
		return nil
	}
	items := make([]T, 0, len(elements))
	dropped := 0
	for _, element := range elements {
		var item T
		if json.Unmarshal(element, &item) != nil {
			dropped++
			continue
		}
		items = append(items, item)
	}
	if dropped > 0 {
		s.reportDropped(dropped, raw, fromFile)
	}
	return items
}

func sectionItems(s section, raw string) ([]byte, error) {
	items := bytes.TrimSpace([]byte(raw))
	if bytes.Equal(items, []byte(nullSection)) {
		return []byte(emptySection), nil
	}
	if len(items) == 0 || items[0] != '[' || !json.Valid(items) {
		return nil, fmt.Errorf("the %s is not a JSON array", s.key)
	}
	return items, nil
}

func saveSection(s section, raw string) error {
	items, err := sectionItems(s, raw)
	if err != nil {
		return err
	}
	dataMutex.Lock()
	defer dataMutex.Unlock()
	if !sectionsSplit {
		if err := migrateSectionsLocked(); err != nil {
			return err
		}
	}
	return s.write(items, s.durable)
}

func writeStored(stored storedData) error {
	carried := stored.carried()
	for _, s := range sections {
		if raw := s.carried(carried); holdsSection(raw) {
			if err := s.write(raw, true); err != nil {
				return err
			}
		}
	}
	if err := writeData(stored.SavedData); err != nil {
		return err
	}
	sectionsSplit = true
	return nil
}

func migrateSectionsLocked() error {
	file, err := readDataFile()
	if err != nil {
		return err
	}
	var carried carriedSections
	if err := decodeDataFile(file, &carried); err != nil {
		return err
	}
	if !carried.listed() {
		sectionsSplit = true
		return nil
	}
	var stored storedData
	if err := decodeDataFile(file, &stored); err != nil {
		return err
	}
	return writeStored(stored)
}

func MigrateSections() {
	dataMutex.Lock()
	defer dataMutex.Unlock()
	if err := migrateSectionsLocked(); err != nil {
		log.Printf("the history and cookies were not moved to their own files: %v", err)
	}
}

func withSections(content []byte, fallback func(section) json.RawMessage) []byte {
	content = bytes.TrimPrefix(content, utf8BOM)
	var carried carriedSections
	if json.Unmarshal(content, &carried) != nil {
		return content
	}
	object, closed := bytes.CutSuffix(bytes.TrimRight(content, " \t\r\n"), []byte("}"))
	if !closed {
		return content
	}
	object = bytes.TrimRight(object, " \t\r\n")
	needsComma := !bytes.HasSuffix(object, []byte("{"))
	merged := bytes.NewBuffer(make([]byte, 0, len(object)+len(sections)*64))
	merged.Write(object)
	for _, s := range sections {
		if holdsSection(s.carried(carried)) {
			continue
		}
		if needsComma {
			merged.WriteByte(',')
		}
		needsComma = true
		merged.WriteString(strconv.Quote(s.key))
		merged.WriteByte(':')
		merged.Write(fallback(s))
	}
	merged.WriteByte('}')
	return merged.Bytes()
}
