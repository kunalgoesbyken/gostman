package mock

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/datafile"
	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	maxResponseBody = 10 << 20
	requestScope    = "request."
	jsonMarker      = "json"
	noVariables     = "{}"
)

var errResponseTooLarge = fmt.Errorf("the response is larger than %d MB once the request values are filled in", maxResponseBody>>20)

type renderer struct {
	exchange  *exchange
	row       datafile.Row
	expansion *engine.Expansion
	written   int
}

func (a answer) render(e *exchange, row datafile.Row) (answer, error) {
	filler := &renderer{exchange: e, row: row}
	headers := make([]Header, len(a.headers))
	for i, header := range a.headers {
		value, err := filler.fill(header.Value, nil)
		if err != nil {
			return answer{}, err
		}
		headers[i] = Header{Key: header.Key, Value: value}
	}
	a.headers = headers
	if a.binary {
		return a, nil
	}
	body, err := filler.fill(string(a.body), escaperFor(a.headers))
	if err != nil {
		return answer{}, err
	}
	a.body = []byte(body)
	return a, nil
}

func (r *renderer) fill(text string, escape func(string) string) (string, error) {
	spans := engine.PlaceholderSpans(text)
	if len(spans) == 0 {
		return text, nil
	}
	var out strings.Builder
	last := 0
	for _, span := range spans {
		out.WriteString(text[last:span[0]])
		value, err := r.resolve(text[span[0]:span[1]], escape)
		if err != nil {
			return "", err
		}
		out.WriteString(value)
		last = span[1]
		if r.written+out.Len() > maxResponseBody {
			return "", errResponseTooLarge
		}
	}
	out.WriteString(text[last:])
	r.written += out.Len()
	if r.written > maxResponseBody {
		return "", errResponseTooLarge
	}
	return out.String(), nil
}

func (r *renderer) resolve(placeholder string, escape func(string) string) (string, error) {
	name := strings.TrimSpace(placeholder[len(placeholderOpen) : len(placeholder)-len(placeholderOpen)])
	if requested, ok := strings.CutPrefix(name, requestScope); ok {
		return escaped(r.exchange.lookup(requested), escape), nil
	}
	if column, ok := strings.CutPrefix(name, rowScope); ok {
		return escaped(rowText(r.row[column]), escape), nil
	}
	if r.expansion == nil {
		expansion, err := engine.NewExpansion(noVariables)
		if err != nil {
			return "", err
		}
		r.expansion = expansion
	}
	value := r.expansion.Text(placeholder)
	return value, r.expansion.Err()
}

func escaped(value string, escape func(string) string) string {
	if escape == nil {
		return value
	}
	return escape(value)
}

func escaperFor(headers []Header) func(string) string {
	for _, header := range headers {
		if header.Key == engine.HeaderContentType && strings.Contains(strings.ToLower(header.Value), jsonMarker) {
			return escapeJSON
		}
	}
	return nil
}

func escapeJSON(value string) string {
	encoded, err := json.Marshal(value)
	if err != nil {
		return ""
	}
	return string(encoded[1 : len(encoded)-1])
}
