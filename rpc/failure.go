package rpc

import (
	"context"
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"google.golang.org/grpc/status"
)

func configError(format string, args ...any) error {
	return &engine.Fault{Kind: engine.ErrorConfig, Message: fmt.Sprintf(format, args...)}
}

func localizedConfigError(code locales.Code, params locales.Params) error {
	return engine.LocalizedFault(engine.ErrorConfig, locales.New(code, params))
}

func classify(ctx context.Context, err error) *engine.Fault {
	if fault := engine.ClassifyFault(ctx, err); fault != nil {
		return fault
	}
	if said := notGrpc(err); said != nil {
		return engine.LocalizedFault(engine.ErrorNetwork, *said)
	}
	return &engine.Fault{Kind: engine.ErrorNetwork, Message: describeError(err), Localized: locales.Whole(err)}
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

func describeError(err error) string {
	if rpcStatus, ok := status.FromError(err); ok {
		return fmt.Sprintf("%s: %s", codeName(rpcStatus.Code()), rpcStatus.Message())
	}
	return engine.DescribeNetworkError(err)
}
