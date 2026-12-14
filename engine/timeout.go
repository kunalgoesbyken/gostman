package engine

import (
	"context"
	"errors"
	"math"
	"strconv"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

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

func requestedTimeout(options Options) time.Duration {
	switch {
	case options.TimeoutMs == NoTimeoutMs:
		return 0
	case options.TimeoutMs > 0:
		return time.Duration(min(int64(options.TimeoutMs), maxTimeoutMs)) * time.Millisecond
	}
	return defaultTimeout
}

func (p Policy) caps(timeout time.Duration) bool {
	return p.MaxTimeout > 0 && (timeout == 0 || timeout > p.MaxTimeout)
}

func (p Policy) Timeout(options Options) time.Duration {
	timeout := requestedTimeout(options)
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
	return context.WithTimeoutCause(ctx, limit, &timeoutCause{limit: limit, capped: p.caps(requestedTimeout(options))})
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
