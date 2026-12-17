package agent

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

type Draft struct {
	Method   string
	URL      string
	Headers  []engine.HeaderEntry
	Body     string
	BodyType string
}

type draftFields struct {
	Method   string `json:"method"`
	URL      string `json:"url"`
	Headers  string `json:"headers"`
	Body     string `json:"body"`
	BodyType string `json:"bodyType"`
}

type headerRow struct {
	engine.HeaderEntry
	Secret *bool `json:"secret,omitempty"`
}

func headerRows(headers []engine.HeaderEntry, plain map[headerPair]bool) (string, error) {
	if len(headers) == 0 {
		return "", nil
	}
	rows := make([]headerRow, len(headers))
	notSecret := false
	for index, header := range headers {
		rows[index] = headerRow{HeaderEntry: header}
		if plain[pairOf(header)] {
			rows[index].Secret = &notSecret
		}
	}
	encoded, err := json.Marshal(rows)
	return string(encoded), err
}

func methodOrDefault(method string) string {
	method = strings.ToUpper(strings.TrimSpace(method))
	if method == "" {
		return http.MethodGet
	}
	return method
}

func (c *Client) Compose(draft Draft) (runner.Listed, error) {
	if strings.TrimSpace(draft.URL) == "" {
		return runner.Listed{}, errors.New("give the request a url")
	}
	rows, err := headerRows(draft.Headers, nil)
	if err != nil {
		return runner.Listed{}, err
	}
	request, err := c.catalog.Normalize(draftFields{
		Method:   methodOrDefault(draft.Method),
		URL:      strings.TrimSpace(draft.URL),
		Headers:  rows,
		Body:     draft.Body,
		BodyType: draft.BodyType,
	})
	request.Name = ""
	return runner.Listed{Request: request}, err
}
