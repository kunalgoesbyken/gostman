package tui

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/charmbracelet/x/ansi"
	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	bodyCapBytes   = 1 << 20
	previewLines   = 40
	previewBytes   = 64 << 10
	tabAsSpaces    = "    "
	bytesPerKilo   = 1024
	jsonIndentUnit = "  "
)

var sizeUnits = []string{"B", "KB", "MB", "GB"}

type extent struct{ width, height int }

func humanSize(size int64) string {
	value, unit := float64(size), 0
	for value >= bytesPerKilo && unit < len(sizeUnits)-1 {
		value /= bytesPerKilo
		unit++
	}
	if unit == 0 {
		return fmt.Sprintf("%d %s", size, sizeUnits[0])
	}
	return fmt.Sprintf("%.1f %s", value, sizeUnits[unit])
}

func plainRows(text string) []string {
	return lines(strings.ReplaceAll(text, "\t", tabAsSpaces))
}

func wrapRows(rows []string, width int) []string {
	if width <= 0 {
		return nil
	}
	wrapped := make([]string, 0, len(rows))
	for _, row := range rows {
		wrapped = append(wrapped, strings.Split(ansi.Hardwrap(row, width, true), "\n")...)
	}
	return wrapped
}

func wordRows(rows []string, width int) []string {
	if width <= 0 {
		return nil
	}
	wrapped := make([]string, 0, len(rows))
	for _, row := range rows {
		wrapped = append(wrapped, strings.Split(ansi.Wrap(row, width, ""), "\n")...)
	}
	return wrapped
}

func scrolled(offset int, key string, page, total int) int {
	last := max(0, total-page)
	switch key {
	case "j", "down":
		offset++
	case "k", "up":
		offset--
	case "pgdown":
		offset += page
	case "pgup":
		offset -= page
	case "g", "home":
		offset = 0
	case "G", "end":
		offset = last
	}
	return max(0, min(offset, last))
}

func firstLines(text string, limit int) ([]string, int) {
	head := text
	if len(head) > previewBytes {
		head = strings.ToValidUTF8(head[:previewBytes], "")
	}
	rows := plainRows(head)
	total := strings.Count(strings.TrimRight(text, "\n"), "\n") + 1
	return rows[:min(len(rows), limit)], max(0, total-limit)
}

func indentedJSON(text string) (string, bool) {
	var out bytes.Buffer
	if err := json.Indent(&out, []byte(engine.TrimBOM(text)), "", jsonIndentUnit); err != nil {
		return text, false
	}
	return out.String(), true
}

func binaryRows(response engine.Response) []string {
	size := response.Size
	if size <= 0 {
		size = int64(base64.StdEncoding.DecodedLen(len(response.Body)))
	}
	return []string{dim.Render(fmt.Sprintf("binary, %d bytes", size))}
}

func bodyRows(response engine.Response) []string {
	if response.BodyEncoding == engine.EncodingBase64 {
		return binaryRows(response)
	}
	var notes []string
	text := response.Body
	pretty := false
	switch {
	case len(text) > bodyCapBytes:
		notes = append(notes, fmt.Sprintf("showing the first %s of %s", humanSize(bodyCapBytes), humanSize(int64(len(text)))))
		text = strings.ToValidUTF8(text[:bodyCapBytes], "")
	case engine.IsJSONType(response.ShownType()):
		text, pretty = indentedJSON(text)
	}
	if response.Truncated {
		notes = append(notes, "truncated: the response was cut at the size limit")
	}
	rows := make([]string, 0, len(notes)+1)
	for _, note := range notes {
		rows = append(rows, warn.Render(note))
	}
	body := plainRows(text)
	if pretty && len(text) <= highlightCapBytes {
		body = colorJSON(body)
	}
	return append(rows, body...)
}
