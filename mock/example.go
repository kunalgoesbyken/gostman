package mock

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/redact"
)

const (
	encodingBase64 = "base64"
	lowestStatus   = 200
)

var highestStatus = engine.HighestStatus

var unservedHeaders = unservedHeaderSet()

func unservedHeaderSet() map[string]bool {
	unserved := map[string]bool{}
	for _, name := range []string{"Connection", "Content-Length", "Date", "Keep-Alive", "Proxy-Authorization", "Proxy-Connection", "Te", "Trailer", "Transfer-Encoding", "Upgrade"} {
		unserved[name] = true
	}
	for _, name := range redact.PrivateResponseHeaders {
		unserved[http.CanonicalHeaderKey(name)] = true
	}
	return unserved
}

type answer struct {
	status  int
	headers []Header
	body    []byte
	binary  bool
}

func parseExamples(raw string) []Example {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	var examples []Example
	if err := json.Unmarshal([]byte(raw), &examples); err != nil {
		return nil
	}
	return examples
}

func selectExample(examples []Example, selectedID string) (Example, bool) {
	if len(examples) == 0 {
		return Example{}, false
	}
	if selectedID != "" {
		for _, example := range examples {
			if example.ID == selectedID {
				return example, true
			}
		}
	}
	for _, example := range examples {
		if example.IsDefault {
			return example, true
		}
	}
	return examples[0], true
}

func answerFrom(example Example) (answer, error) {
	body, err := exampleBody(example)
	if err != nil {
		return answer{}, err
	}
	headers := servedHeaders(example.Headers)
	if example.ContentType != "" && !hasHeader(headers, engine.HeaderContentType) {
		headers = append(headers, Header{Key: engine.HeaderContentType, Value: example.ContentType})
	}
	return answer{status: servedStatus(example.Status), headers: headers, body: body, binary: example.BodyEncoding == encodingBase64}, nil
}

func exampleBody(example Example) ([]byte, error) {
	if example.BodyEncoding != encodingBase64 {
		return []byte(example.Body), nil
	}
	body, err := base64.StdEncoding.DecodeString(example.Body)
	if err != nil {
		return nil, locales.Errorf(locales.MockRouteExampleBodyInvalid, locales.Params{"name": example.Name})
	}
	return body, nil
}

func servedStatus(status int) int {
	if status < lowestStatus || status > highestStatus {
		return http.StatusOK
	}
	return status
}

func servedHeaders(stored []Header) []Header {
	kept := make([]Header, 0, len(stored))
	for _, header := range stored {
		name := http.CanonicalHeaderKey(strings.TrimSpace(header.Key))
		if name == "" || unservedHeaders[name] {
			continue
		}
		kept = append(kept, Header{Key: name, Value: header.Value})
	}
	return kept
}

func hasHeader(headers []Header, name string) bool {
	return slices.ContainsFunc(headers, func(header Header) bool { return header.Key == name })
}

func problem(status int, message string) answer {
	body, _ := json.Marshal(map[string]string{"error": message})
	return answer{
		status:  status,
		headers: []Header{{Key: engine.HeaderContentType, Value: engine.ContentTypeJSON}},
		body:    body,
	}
}
