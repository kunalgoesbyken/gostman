package tui

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
)

const jsonContentType = "application/json"

type pathFilter struct {
	text    string
	rows    []string
	problem string
}

func newPathFilter(text string, body rawBody) pathFilter {
	if strings.TrimSpace(text) == "" {
		return pathFilter{}
	}
	result, err := queryJSON(body.jsonText(), text)
	if err != nil {
		return pathFilter{text: text, problem: err.Error()}
	}
	return pathFilter{text: text, rows: bodyRows(engine.Response{Body: result, ContentType: jsonContentType})}
}

func (f pathFilter) apply(rows []string) stageResult {
	if f.problem != "" {
		return stageResult{rows: rows, label: warn.Render("filter: " + inline(f.problem))}
	}
	return stageResult{rows: f.rows, label: accent.Render("filter " + inline(f.text))}
}
