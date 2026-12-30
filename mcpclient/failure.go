package mcpclient

import (
	"context"
	"fmt"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

func encodeError(err error) error {
	return engine.LocalizedFault(engine.ErrorConfig, locales.New(locales.EngineMcpEncodeFailed, locales.Params{"detail": err.Error()}))
}

func configError(format string, args ...any) error {
	return &engine.Fault{Kind: engine.ErrorConfig, Message: fmt.Sprintf(format, args...)}
}

func protocolError(format string, args ...any) error {
	return &engine.Fault{Kind: engine.ErrorNetwork, Message: fmt.Sprintf(format, args...)}
}

func classify(ctx context.Context, err error) *engine.Fault {
	if fault := engine.ClassifyFault(ctx, err); fault != nil {
		return fault
	}
	return &engine.Fault{Kind: engine.ErrorNetwork, Message: err.Error()}
}
