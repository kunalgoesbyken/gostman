package datafile

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"path"
	"slices"
	"strconv"
	"strings"
)

const maxSpreadsheetPart = 64 << 20

const maxSpreadsheetColumns = 16384

const maxSpreadsheetCells = 1 << 22

var errTooManyCells = errors.New("the workbook has too many cells for a data file")

type sheetRef struct {
	Name string `xml:"name,attr"`
	ID   string `xml:"http://schemas.openxmlformats.org/officeDocument/2006/relationships id,attr"`
}

type workbookXML struct {
	Sheets []sheetRef `xml:"sheets>sheet"`
}

type relationshipsXML struct {
	Items []struct {
		ID     string `xml:"Id,attr"`
		Target string `xml:"Target,attr"`
	} `xml:"Relationship"`
}

type richText struct {
	Plain string   `xml:"t"`
	Runs  []string `xml:"r>t"`
}

func (r richText) text() string {
	return r.Plain + strings.Join(r.Runs, "")
}

type sharedStringsXML struct {
	Items []richText `xml:"si"`
}

type cellXML struct {
	Ref    string    `xml:"r,attr"`
	Type   string    `xml:"t,attr"`
	Value  string    `xml:"v"`
	Inline *richText `xml:"is"`
}

type rowXML struct {
	Cells []cellXML `xml:"c"`
}

type sheetXML struct {
	Rows []rowXML `xml:"sheetData>row"`
}

func parseXLSXRows(content []byte) ([]Row, error) {
	archive, err := zip.NewReader(bytes.NewReader(content), int64(len(content)))
	if err != nil {
		return nil, errors.New("the file is not a valid XLSX workbook")
	}
	parts := map[string]*zip.File{}
	for _, file := range archive.File {
		parts[file.Name] = file
	}
	sheetPath, err := firstSheetPath(parts)
	if err != nil {
		return nil, err
	}
	var shared sharedStringsXML
	if part, found := parts["xl/sharedStrings.xml"]; found {
		if err := decodePart(part, &shared); err != nil {
			return nil, err
		}
	}
	sheetPart, found := parts[sheetPath]
	if !found {
		return nil, errors.New("the first sheet is missing from the workbook")
	}
	var sheet sheetXML
	if err := decodePart(sheetPart, &sheet); err != nil {
		return nil, err
	}
	return sheetRows(sheet, shared)
}

func firstSheetPath(parts map[string]*zip.File) (string, error) {
	workbookPart, found := parts["xl/workbook.xml"]
	if !found {
		return "", errors.New("the file is not a valid XLSX workbook")
	}
	var workbook workbookXML
	if err := decodePart(workbookPart, &workbook); err != nil {
		return "", err
	}
	if len(workbook.Sheets) == 0 {
		return "", errors.New("the workbook has no sheets")
	}
	if relsPart, found := parts["xl/_rels/workbook.xml.rels"]; found {
		var rels relationshipsXML
		if err := decodePart(relsPart, &rels); err != nil {
			return "", err
		}
		for _, item := range rels.Items {
			if item.ID != workbook.Sheets[0].ID {
				continue
			}
			if strings.HasPrefix(item.Target, "/") {
				return strings.TrimPrefix(item.Target, "/"), nil
			}
			return path.Join("xl", item.Target), nil
		}
	}
	return "xl/worksheets/sheet1.xml", nil
}

func decodePart(part *zip.File, into any) error {
	reader, err := part.Open()
	if err != nil {
		return err
	}
	defer reader.Close()
	var buffer bytes.Buffer
	if _, err := io.Copy(&buffer, io.LimitReader(reader, maxSpreadsheetPart+1)); err != nil {
		return err
	}
	if buffer.Len() > maxSpreadsheetPart {
		return errors.New("the workbook is too large")
	}
	if err := xml.Unmarshal(buffer.Bytes(), into); err != nil {
		return fmt.Errorf("the workbook cannot be read: %w", err)
	}
	return nil
}

func sheetRows(sheet sheetXML, shared sharedStringsXML) ([]Row, error) {
	var table [][]string
	cells := 0
	for _, row := range sheet.Rows {
		var line []string
		for _, cell := range row.Cells {
			column := columnIndex(cell.Ref)
			if column < 0 {
				column = len(line)
			}
			if column >= maxSpreadsheetColumns {
				return nil, errors.New("the workbook has a cell beyond the column limit")
			}
			if column >= len(line) {
				cells += column + 1 - len(line)
				if cells > maxSpreadsheetCells {
					return nil, errTooManyCells
				}
				line = append(line, make([]string, column+1-len(line))...)
			}
			line[column] = cellText(cell, shared)
		}
		table = append(table, line)
	}
	if len(table) == 0 {
		return nil, nil
	}
	header := trimmed(table[0])
	lines := slices.DeleteFunc(table[1:], blankLine)
	if namedColumns(header)*len(lines) > maxSpreadsheetCells {
		return nil, errTooManyCells
	}
	return tableRows(header, lines), nil
}

func namedColumns(header []string) int {
	count := 0
	for _, name := range header {
		if name != "" {
			count++
		}
	}
	return count
}

func blankLine(line []string) bool {
	return !slices.ContainsFunc(line, func(value string) bool { return strings.TrimSpace(value) != "" })
}

func cellText(cell cellXML, shared sharedStringsXML) string {
	switch cell.Type {
	case "s":
		index, err := strconv.Atoi(strings.TrimSpace(cell.Value))
		if err != nil || index < 0 || index >= len(shared.Items) {
			return ""
		}
		return shared.Items[index].text()
	case "inlineStr":
		if cell.Inline == nil {
			return ""
		}
		return cell.Inline.text()
	case "b":
		if strings.TrimSpace(cell.Value) == "1" {
			return "true"
		}
		return "false"
	default:
		return strings.TrimSpace(cell.Value)
	}
}

func columnIndex(ref string) int {
	index := 0
	letters := 0
	for _, character := range ref {
		if character < 'A' || character > 'Z' {
			break
		}
		index = index*26 + int(character-'A') + 1
		letters++
		if index > maxSpreadsheetColumns {
			return maxSpreadsheetColumns
		}
	}
	if letters == 0 {
		return -1
	}
	return index - 1
}
