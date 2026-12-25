package engine

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"math"
	"strconv"
	"time"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
)

//go:embed defaults.json
var defaultsJSON []byte

var DefaultTimeout = time.Duration(jsonvalue.Embedded[struct {
	TimeoutSeconds int `json:"timeoutSeconds"`
}](defaultsJSON).TimeoutSeconds) * time.Second

type timeoutCause struct {
	limit  time.Duration
	capped bool
}

func (c *timeoutCause) Error() string {
	return context.DeadlineExceeded.Error()
}

func (c *timeoutCause) Is(target error) bool {
	return target == context.DeadlineExceeded
}

const maxTimeoutMs int64 = math.MaxInt64 / int64(time.Millisecond)

func (o *Options) UnmarshalJSON(data []byte) error {
	type plain Options
	saved := struct {
		plain
		TimeoutMs *json.RawMessage `json:"timeoutMs"`
	}{plain: plain(*o)}
	if err := json.Unmarshal(data, &saved); err != nil {
		return err
	}
	*o = Options(saved.plain)
	if saved.TimeoutMs == nil {
		return nil
	}
	timeout, err := clampedMilliseconds(string(*saved.TimeoutMs))
	if err != nil {
		return err
	}
	o.TimeoutMs = timeout
	return nil
}

func clampedMilliseconds(number string) (int, error) {
	if whole, err := strconv.ParseInt(number, 10, 64); err == nil {
		return int(max(math.MinInt, min(math.MaxInt, whole))), nil
	}
	value, err := strconv.ParseFloat(number, 64)
	if err != nil && !errors.Is(err, strconv.ErrRange) {
		return 0, errors.New("options.timeoutMs must be a number of milliseconds")
	}
	switch {
	case value >= math.MaxInt:
		return math.MaxInt, nil
	case value <= math.MinInt:
		return math.MinInt, nil
	}
	return int(value), nil
}

func TimeoutFromSeconds(text string) int {
	seconds, err := strconv.ParseFloat(text, 64)
	if err != nil && !errors.Is(err, strconv.ErrRange) {
		return 0
	}
	switch {
	case seconds == 0:
		return NoTimeoutMs
	case !(seconds > 0):
		return 0
	}
	return int(max(1, min(seconds*1000, float64(maxTimeoutMs))))
}

func (p Policy) requestedTimeout(options Options) time.Duration {
	switch {
	case options.TimeoutMs == NoTimeoutMs:
		return p.NoTimeoutLimit
	case options.TimeoutMs > 0:
		return time.Duration(min(int64(options.TimeoutMs), maxTimeoutMs)) * time.Millisecond
	}
	return DefaultTimeout
}

func (p Policy) caps(timeout time.Duration) bool {
	return p.MaxTimeout > 0 && (timeout == 0 || timeout > p.MaxTimeout)
}

func (p Policy) Timeout(options Options) time.Duration {
	timeout := p.requestedTimeout(options)
	if p.caps(timeout) {
		return p.MaxTimeout
	}
	return timeout
}

func (p Policy) WithTimeout(ctx context.Context, options Options) (context.Context, context.CancelFunc) {
	limit := p.Timeout(options)
	if limit == 0 {
		return context.WithCancel(ctx)
	}
	return context.WithTimeoutCause(ctx, limit, &timeoutCause{limit: limit, capped: p.caps(p.requestedTimeout(options))})
}

func TimeoutMessage(ctx context.Context) locales.Message {
	var cause *timeoutCause
	if !errors.As(context.Cause(ctx), &cause) {
		return locales.New(locales.EngineFailureTimeout, nil)
	}
	code := locales.EngineFailureTimeoutAfter
	if cause.capped {
		code = locales.EngineFailureTimeoutCapped
	}
	return locales.New(code, locales.Params{"seconds": strconv.FormatFloat(cause.limit.Seconds(), 'f', -1, 64)})
}
