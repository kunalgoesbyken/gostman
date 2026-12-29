package sandbox

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"
)

const internalLimit = time.Minute

type stopped struct {
	message string
	cause   error
}

func (e *stopped) Error() string {
	return e.message
}

func (e *stopped) Unwrap() error {
	return e.cause
}

func spoiled(err error) bool {
	return errors.Is(err, errExpired) || errors.Is(err, errMemory) || errors.Is(err, errPanicked) || errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded)
}

type Limits struct {
	SendTimeout time.Duration
	Sends       int
	FlowSteps   int
}

type Allowance struct {
	Limit   int64  `json:"limit"`
	Message string `json:"message"`
}

func (a Allowance) duration() time.Duration {
	return time.Duration(a.Limit) * time.Millisecond
}

type Sandbox struct {
	mu       sync.Mutex
	shared   *machine
	standard Allowance
	limits   Limits
}

func New() (*Sandbox, error) {
	return around(boot())
}

func Spare(ctx context.Context) (*Sandbox, error) {
	return around(spares.take(ctx))
}

func around(shared *machine, err error) (*Sandbox, error) {
	if err != nil {
		return nil, err
	}
	return &Sandbox{
		shared: shared,
		standard: Allowance{
			Limit:   internalLimit.Milliseconds(),
			Message: fmt.Sprintf("the script runtime took more than %d seconds on its own work and was stopped", int(internalLimit.Seconds())),
		},
		limits: Limits{
			SendTimeout: time.Duration(shared.exports.Get(sendTimeoutExport).ToInteger()) * time.Millisecond,
			Sends:       int(shared.exports.Get(sendsExport).ToInteger()),
			FlowSteps:   int(shared.exports.Get(stepsExport).ToInteger()),
		},
	}, nil
}

func (s *Sandbox) Allowance(milliseconds int64, script bool) (Allowance, error) {
	var allowance Allowance
	err := s.Call(allowanceExport, &allowance, milliseconds, script)
	return allowance, err
}

func (s *Sandbox) ExtractAllowance(milliseconds int64) (Allowance, error) {
	var allowance Allowance
	err := s.Call(extractExport, &allowance, milliseconds)
	return allowance, err
}

func (s *Sandbox) Limits() Limits {
	return s.limits
}

func (s *Sandbox) Call(function string, result any, arguments ...any) error {
	return s.Within(context.Background(), function, result, arguments...)
}

func (s *Sandbox) Within(ctx context.Context, function string, result any, arguments ...any) error {
	return s.execute(ctx, s.standard, function, result, arguments)
}

func (s *Sandbox) Shared(allowance Allowance, function string, result any, arguments ...any) error {
	return s.execute(context.Background(), allowance, function, result, arguments)
}

func (s *Sandbox) execute(ctx context.Context, allowance Allowance, function string, result any, arguments []any) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := ctx.Err(); err != nil {
		return err
	}
	if s.shared == nil {
		shared, err := boot()
		if err != nil {
			return err
		}
		s.shared = shared
	}
	err := s.run(ctx, s.shared, allowance, function, result, arguments)
	if spoiled(err) {
		s.shared = nil
	}
	return err
}

func (s *Sandbox) Isolated(ctx context.Context, allowance Allowance, bridge Bridge, function string, result any, arguments ...any) error {
	isolated, err := spares.take(ctx)
	if err != nil {
		return err
	}
	if err := connect(isolated.vm, bridge); err != nil {
		return err
	}
	return s.run(context.Background(), isolated, allowance, function, result, arguments)
}

func (s *Sandbox) run(ctx context.Context, target *machine, allowance Allowance, function string, result any, arguments []any) error {
	encoded, err := target.invoke(ctx, function, allowance.duration(), arguments)
	if errors.Is(err, errExpired) {
		return &stopped{message: allowance.Message, cause: errExpired}
	}
	if errors.Is(err, errMemory) {
		return &stopped{message: fmt.Sprintf("the script used more than %d MB of memory and was stopped", memoryAllowance>>20), cause: errMemory}
	}
	if err != nil {
		return err
	}
	return decodeResult(encoded, result)
}
