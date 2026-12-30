package engine

import (
	"context"
	"errors"

	"github.com/kunalgoesbyken/gostman/locales"
)

type Fault struct {
	Kind      string
	Message   string
	Localized *locales.Message
}

func (f *Fault) Error() string { return f.Message }

func (f *Fault) Unwrap() error {
	if f.Localized == nil {
		return nil
	}
	return &locales.Error{Message: *f.Localized}
}

func (f *Fault) Unavailable() bool { return f.Kind == ErrorUnavailable }

func (f *Fault) Response() Response {
	if f.Localized != nil && f.Message == f.Localized.String() {
		return Failed(f.Kind, *f.Localized)
	}
	return Failure(f.Kind, f.Message)
}

func LocalizedFault(kind string, said locales.Message) *Fault {
	return &Fault{Kind: kind, Message: said.String(), Localized: &said}
}

func ClassifyFault(ctx context.Context, err error) *Fault {
	var known *Fault
	switch {
	case errors.As(err, &known):
		return known
	case IsBlockedAddress(err):
		if said := BlockedMessage(err); said != nil {
			return LocalizedFault(ErrorBlocked, *said)
		}
		return &Fault{Kind: ErrorBlocked, Message: err.Error()}
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		return LocalizedFault(ErrorTimeout, TimeoutMessage(ctx))
	case errors.Is(ctx.Err(), context.Canceled):
		return LocalizedFault(ErrorCancelled, locales.New(locales.EngineFailureCancelled, nil))
	}
	return nil
}
