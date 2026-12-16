package mcpclient

import (
	"context"
	"errors"
	"fmt"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

type failure struct {
	kind      string
	message   string
	localized *locales.Message
}

func (f *failure) Error() string { return f.message }

func (f *failure) Unwrap() error {
	if f.localized == nil {
		return nil
	}
	return &locales.Error{Message: *f.localized}
}

func (f *failure) Unavailable() bool { return f.kind == engine.ErrorUnavailable }

func (f *failure) response() engine.Response {
	if f.localized != nil {
		return engine.Failed(f.kind, *f.localized)
	}
	return engine.Failure(f.kind, f.message)
}

func localizedFailure(kind string, said locales.Message) *failure {
	return &failure{kind: kind, message: said.String(), localized: &said}
}

func encodeError(err error) error {
	return localizedFailure(engine.ErrorConfig, locales.New(locales.EngineMcpEncodeFailed, locales.Params{"detail": err.Error()}))
}

func configError(format string, args ...any) error {
	return &failure{kind: engine.ErrorConfig, message: fmt.Sprintf(format, args...)}
}

func protocolError(format string, args ...any) error {
	return &failure{kind: engine.ErrorNetwork, message: fmt.Sprintf(format, args...)}
}

func blocked(err error) *failure {
	said := engine.BlockedMessage(err)
	if said == nil {
		return &failure{kind: engine.ErrorBlocked, message: err.Error()}
	}
	return localizedFailure(engine.ErrorBlocked, *said)
}

func classify(ctx context.Context, err error) *failure {
	var known *failure
	switch {
	case errors.As(err, &known):
		return known
	case engine.IsBlockedAddress(err):
		return blocked(err)
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		return localizedFailure(engine.ErrorTimeout, engine.TimeoutMessage(ctx))
	case errors.Is(ctx.Err(), context.Canceled):
		return localizedFailure(engine.ErrorCancelled, locales.New(locales.EngineFailureCancelled, nil))
	default:
		return &failure{kind: engine.ErrorNetwork, message: err.Error()}
	}
}
