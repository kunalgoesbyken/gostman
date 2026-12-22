package engine

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

type Incomplete struct {
	Reason    string          `json:"reason"`
	Received  int64           `json:"received"`
	Expected  int64           `json:"expected,omitempty"`
	Text      string          `json:"text"`
	Localized locales.Message `json:"localized"`
}

type countingReader struct {
	source io.Reader
	count  int64
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.source.Read(p)
	c.count += int64(n)
	return n, err
}

type incompleteCodes struct {
	reason string
	known  locales.Code
	open   locales.Code
}

var (
	incompleteClosed    = incompleteCodes{ErrorNetwork, locales.EngineIncompleteClosedOf, locales.EngineIncompleteClosed}
	incompleteFailed    = incompleteCodes{ErrorNetwork, locales.EngineIncompleteFailedOf, locales.EngineIncompleteFailed}
	incompleteTimeout   = incompleteCodes{ErrorTimeout, locales.EngineIncompleteTimeoutOf, locales.EngineIncompleteTimeout}
	incompleteCancelled = incompleteCodes{ErrorCancelled, locales.EngineIncompleteCancelledOf, locales.EngineIncompleteCancelled}
)

func incompleteBody(ctx context.Context, incoming *http.Response, started time.Time, err error, received int64) *Incomplete {
	codes, detail := incompleteClosed, ""
	switch {
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		codes = incompleteTimeout
	case errors.Is(ctx.Err(), context.Canceled):
		codes = incompleteCancelled
	case !errors.Is(err, io.ErrUnexpectedEOF) && !errors.Is(err, io.EOF):
		codes, detail = incompleteFailed, err.Error()
	}
	expected := max(incoming.ContentLength, 0)
	code := codes.open
	if expected > 0 {
		code = codes.known
	}
	message := locales.New(code, locales.Params{
		"status":   incoming.StatusCode,
		"received": received,
		"count":    received,
		"expected": expected,
		"seconds":  secondsLabel(ctx, started),
	}).WithDetail(detail)
	return &Incomplete{Reason: codes.reason, Received: received, Expected: expected, Text: message.English(), Localized: message}
}

func secondsLabel(ctx context.Context, started time.Time) string {
	var cause *timeoutCause
	if errors.As(context.Cause(ctx), &cause) {
		return strconv.FormatFloat(cause.limit.Seconds(), 'f', -1, 64)
	}
	return strconv.FormatFloat(time.Since(started).Round(100*time.Millisecond).Seconds(), 'f', -1, 64)
}

func (r Response) problem() (string, bool) {
	switch {
	case r.Error != "":
		return r.Body, true
	case r.Incomplete != nil:
		return r.Incomplete.Text, true
	}
	return "", false
}
