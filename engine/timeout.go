package engine

import (
	"context"
	"errors"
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
