package tui

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
)

const (
	disabledPrefix  = "# "
	headerSeparator = ":"
	emptyObjectText = "{}"
)

type headerRow struct {
	Key     string `json:"key"`
	Value   string `json:"value"`
	Enabled bool   `json:"enabled"`
	Secret  *bool  `json:"secret,omitempty"`
}

func (r *headerRow) UnmarshalJSON(data []byte) error {
	type fields headerRow
	parsed := fields{Enabled: true}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&parsed); err != nil {
		return err
	}
	*r = headerRow(parsed)
	return nil
}

func decodeHeaderRows(text string) ([]headerRow, error) {
	trimmed := strings.TrimSpace(text)
	if trimmed == "" || trimmed == emptyObjectText {
		return nil, nil
	}
	var rows []headerRow
	err := json.Unmarshal([]byte(trimmed), &rows)
	return rows, err
}

func encodeHeaderRows(rows []headerRow) (string, error) {
	if rows == nil {
		rows = []headerRow{}
	}
	encoded, err := json.Marshal(rows)
	return string(encoded), err
}

func (r headerRow) line() string {
	text := r.Key + headerSeparator + " " + r.Value
	if r.Enabled {
		return text
	}
	return disabledPrefix + text
}

func headerEditorText(rows []headerRow) string {
	rendered := make([]string, len(rows))
	for i, row := range rows {
		rendered[i] = row.line()
	}
	return strings.Join(rendered, "\n")
}

func parseHeaderLine(line string) headerRow {
	row := headerRow{Enabled: true}
	if rest, disabled := strings.CutPrefix(line, disabledPrefix); disabled {
		row.Enabled = false
		line = rest
	}
	key, value, _ := strings.Cut(line, headerSeparator)
	row.Key = strings.TrimSpace(key)
	row.Value = strings.TrimPrefix(value, " ")
	return row
}

func parseHeaderEditor(text string) []headerRow {
	var rows []headerRow
	for _, line := range strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n") {
		if strings.TrimSpace(line) == "" {
			continue
		}
		rows = append(rows, parseHeaderLine(line))
	}
	return rows
}

func (r headerRow) shown() headerRow {
	r.Secret = nil
	return r
}

func shownRows(rows []headerRow) []headerRow {
	shown := make([]headerRow, len(rows))
	for index, row := range rows {
		shown[index] = row.shown()
	}
	return shown
}

func survivesEditor(rows []headerRow) bool {
	return slices.Equal(parseHeaderEditor(headerEditorText(rows)), shownRows(rows))
}

func carryMarks(edited, original []headerRow) []headerRow {
	for index, row := range edited {
		for _, before := range original {
			if before.Secret != nil && before.Key == row.Key && before.Value == row.Value && before.Enabled == row.Enabled {
				edited[index].Secret = before.Secret
				break
			}
		}
	}
	return edited
}
