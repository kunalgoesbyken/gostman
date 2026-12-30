package datafile

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

type Row map[string]json.RawMessage

func Load(path string) ([]Row, error) {
	content, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("cannot read the data file: %w", err)
	}
	return Parse(path, content)
}

func Parse(path string, content []byte) ([]Row, error) {
	var rows []Row
	var err error
	extension := strings.ToLower(filepath.Ext(path))
	if extension == ".xlsx" {
		rows, err = parseXLSXRows(content)
		return finishRows(path, rows, err)
	}
	content, err = DecodeText(content)
	if err != nil {
		return nil, fmt.Errorf("cannot read the data file: %w", err)
	}
	if extension == ".json" {
		rows, err = parseJSONRows(content)
	} else {
		rows, err = parseCSVRows(content)
	}
	return finishRows(path, rows, err)
}

func finishRows(path string, rows []Row, err error) ([]Row, error) {
	if err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	if len(rows) == 0 {
		return nil, fmt.Errorf("%s has no rows", path)
	}
	return rows, nil
}

func parseCSVRows(content []byte) ([]Row, error) {
	reader := csv.NewReader(bytes.NewReader(content))
	reader.FieldsPerRecord = -1
	reader.TrimLeadingSpace = true
	records, err := reader.ReadAll()
	if err != nil {
		return nil, fmt.Errorf("the CSV cannot be read: %w", err)
	}
	if len(records) == 0 {
		return nil, nil
	}
	lines := slices.DeleteFunc(records[1:], func(record []string) bool { return len(record) == 1 && strings.TrimSpace(record[0]) == "" })
	return tableRows(trimmed(records[0]), lines), nil
}

func trimmed(names []string) []string {
	for index, name := range names {
		names[index] = strings.TrimSpace(name)
	}
	return names
}

func tableRows(header []string, lines [][]string) []Row {
	var rows []Row
	for _, line := range lines {
		row := Row{}
		for index, name := range header {
			if name == "" {
				continue
			}
			value := ""
			if index < len(line) {
				value = line[index]
			}
			encoded, _ := json.Marshal(value)
			row[name] = encoded
		}
		rows = append(rows, row)
	}
	return rows
}

func parseJSONRows(content []byte) ([]Row, error) {
	var rows []Row
	if err := json.Unmarshal(content, &rows); err != nil {
		return nil, errors.New("a JSON data file must be an array of objects, one object per iteration")
	}
	return rows, nil
}
