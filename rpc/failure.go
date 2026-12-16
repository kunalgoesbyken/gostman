package rpc

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"google.golang.org/grpc/status"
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

func (f *failure) withMessage(said locales.Message) *failure {
	return &failure{kind: f.kind, message: said.String(), localized: &said}
}

func (f *failure) response() engine.Response {
	if f.localized != nil && f.message == f.localized.String() {
		return engine.Failed(f.kind, *f.localized)
	}
	return engine.Failure(f.kind, f.message)
}

func configError(format string, args ...any) error {
	return &failure{kind: engine.ErrorConfig, message: fmt.Sprintf(format, args...)}
}

func localizedConfigError(code locales.Code, params locales.Params) error {
	localized := locales.New(code, params)
	return &failure{kind: engine.ErrorConfig, message: localized.String(), localized: &localized}
}

func classify(ctx context.Context, err error) *failure {
	var known *failure
	switch {
	case errors.As(err, &known):
		return known
	case engine.IsBlockedAddress(err):
		return blocked(err)
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		return (&failure{kind: engine.ErrorTimeout}).withMessage(engine.TimeoutMessage(ctx))
	case errors.Is(ctx.Err(), context.Canceled):
		return (&failure{kind: engine.ErrorCancelled}).withMessage(locales.New(locales.EngineFailureCancelled, nil))
	default:
		if said := notGrpc(err); said != nil {
			return (&failure{kind: engine.ErrorNetwork}).withMessage(*said)
		}
		return &failure{kind: engine.ErrorNetwork, message: describeError(err), localized: locales.Whole(err)}
	}
}

const unexpectedContentType = `received unexpected content-type "`

func notGrpc(err error) *locales.Message {
	rpcStatus, ok := status.FromError(err)
	if !ok {
		return nil
	}
	_, after, found := strings.Cut(rpcStatus.Message(), unexpectedContentType)
	if !found {
		return nil
	}
	contentType, _, closed := strings.Cut(after, `"`)
	if !closed || contentType == "" {
		return nil
	}
	said := locales.New(locales.EngineGrpcNotGrpc, locales.Params{"type": contentType})
	return &said
}

func blocked(err error) *failure {
	said := engine.BlockedMessage(err)
	if said == nil {
		return &failure{kind: engine.ErrorBlocked, message: err.Error()}
	}
	return (&failure{kind: engine.ErrorBlocked}).withMessage(*said)
}

func describeError(err error) string {
	if rpcStatus, ok := status.FromError(err); ok {
		return fmt.Sprintf("%s: %s", codeName(rpcStatus.Code()), rpcStatus.Message())
	}
	return engine.DescribeNetworkError(err)
}
