package sandbox

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"sync"
	"time"

	"github.com/dlclark/regexp2"
	"github.com/dop251/goja"
)

//go:embed bundle.js
var bundle string

const (
	bundleName    = "bundle.js"
	exportsName   = "gostman"
	messageField  = "message"
	encodedAbsent = "null"

	patternAllowance = time.Second
	mostReused       = 16
)

var (
	errExpired  = errors.New("the script ran out of time")
	errMemory   = errors.New("the script used too much memory")
	errStalled  = errors.New("the script is waiting for something that never happens")
	errPanicked = errors.New("the script runtime stopped on an internal error")
)

var promiseType = reflect.TypeOf((*goja.Promise)(nil))

var limitPatterns = sync.OnceFunc(func() {
	regexp2.DefaultMatchTimeout = patternAllowance
})

type Reused struct {
	value any
}

func Reuse(value any) *Reused {
	return &Reused{value: value}
}

type Merged struct {
	base *Reused
	over any
}

func Merge(base *Reused, over any) *Merged {
	return &Merged{base: base, over: over}
}

var compiled = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile(bundleName, bundle, true)
})

type machine struct {
	vm        *goja.Runtime
	exports   *goja.Object
	timers    *timers
	rejected  *rejections
	parse     goja.Callable
	stringify goja.Callable
	reused    map[*Reused]goja.Value
}

func boot() (*machine, error) {
	limitPatterns()
	program, err := compiled()
	if err != nil {
		return nil, fmt.Errorf("the script runtime does not compile: %w", err)
	}
	vm := goja.New()
	pending := &timers{}
	pending.install(vm)
	if err := installGlobals(vm); err != nil {
		return nil, fmt.Errorf("the script runtime does not start: %w", err)
	}
	if err := installWeb(vm); err != nil {
		return nil, fmt.Errorf("the script runtime does not start: %w", err)
	}
	if _, err := vm.RunProgram(program); err != nil {
		return nil, fmt.Errorf("the script runtime does not start: %w", err)
	}
	exports := vm.Get(exportsName).ToObject(vm)
	if err := checkExports(exports); err != nil {
		return nil, err
	}
	if err := vm.Set(exportsName, goja.Undefined()); err != nil {
		return nil, fmt.Errorf("the script runtime does not start: %w", err)
	}
	codec := vm.Get("JSON").ToObject(vm)
	parse, _ := goja.AssertFunction(codec.Get("parse"))
	stringify, _ := goja.AssertFunction(codec.Get("stringify"))
	booted := &machine{
		vm:        vm,
		exports:   exports,
		timers:    pending,
		rejected:  &rejections{},
		parse:     parse,
		stringify: stringify,
		reused:    map[*Reused]goja.Value{},
	}
	vm.SetPromiseRejectionTracker(booted.rejected.track)
	if err := vm.Set(hostRejectionsName, booted.takeRejections); err != nil {
		return nil, fmt.Errorf("the script runtime does not start: %w", err)
	}
	return booted, nil
}

func (m *machine) invoke(ctx context.Context, function string, limit time.Duration, arguments []any) (encoded string, err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			encoded, err = "", fmt.Errorf("%w: %v", errPanicked, recovered)
		}
	}()
	callee, ok := goja.AssertFunction(m.exports.Get(function))
	if !ok {
		return "", fmt.Errorf("the script runtime has no %s function", function)
	}
	values, err := m.decodeAll(arguments)
	if err != nil {
		return "", err
	}

	m.rejected.clear()
	deadline := time.Now().Add(limit)
	guard := watch(ctx, m.vm, limit)
	defer guard.release()

	returned, err := callee(goja.Undefined(), values...)
	if err != nil {
		return "", m.failure(err)
	}
	settled, err := m.settle(returned, deadline)
	if err != nil {
		return "", err
	}
	return m.encode(settled)
}

func (m *machine) decodeAll(arguments []any) ([]goja.Value, error) {
	values := make([]goja.Value, 0, len(arguments))
	for _, argument := range arguments {
		value, err := m.decode(argument)
		if err != nil {
			return nil, err
		}
		values = append(values, value)
	}
	return values, nil
}

func (m *machine) decode(argument any) (goja.Value, error) {
	if merged, ok := argument.(*Merged); ok && merged != nil {
		return m.merge(merged)
	}
	reused, ok := argument.(*Reused)
	if !ok || reused == nil {
		return m.convert(argument)
	}
	if value, held := m.reused[reused]; held {
		return value, nil
	}
	value, err := m.convert(reused.value)
	if err != nil {
		return nil, err
	}
	if len(m.reused) >= mostReused {
		clear(m.reused)
	}
	m.reused[reused] = value
	return value, nil
}

func (m *machine) merge(merged *Merged) (goja.Value, error) {
	base, err := m.decode(merged.base)
	if err != nil {
		return nil, err
	}
	over, err := m.convert(merged.over)
	if err != nil {
		return nil, err
	}
	combined := m.vm.NewObject()
	for _, source := range []*goja.Object{base.ToObject(m.vm), over.ToObject(m.vm)} {
		for _, key := range source.Keys() {
			if err := combined.Set(key, source.Get(key)); err != nil {
				return nil, err
			}
		}
	}
	return combined, nil
}

func (m *machine) convert(argument any) (goja.Value, error) {
	encoded, err := json.Marshal(argument)
	if err != nil {
		return nil, err
	}
	value, err := m.parse(goja.Undefined(), m.vm.ToValue(string(encoded)))
	if err != nil {
		return nil, m.failure(err)
	}
	return value, nil
}

func (m *machine) encode(value goja.Value) (string, error) {
	encoded, err := m.stringify(goja.Undefined(), value)
	if err != nil {
		return "", m.failure(err)
	}
	if goja.IsUndefined(encoded) {
		return encodedAbsent, nil
	}
	return encoded.String(), nil
}

func asPromise(value goja.Value) (*goja.Promise, bool) {
	object, ok := value.(*goja.Object)
	if !ok || object.ExportType() != promiseType {
		return nil, false
	}
	promise, ok := object.Export().(*goja.Promise)
	return promise, ok
}

func (m *machine) settle(value goja.Value, deadline time.Time) (goja.Value, error) {
	promise, ok := asPromise(value)
	if !ok {
		return value, nil
	}
	for promise.State() == goja.PromiseStatePending {
		if err := m.timers.runNext(deadline); err != nil {
			return nil, m.failure(err)
		}
	}
	if promise.State() == goja.PromiseStateRejected {
		return nil, errors.New(m.describe(promise.Result()))
	}
	return promise.Result(), nil
}

func (m *machine) failure(err error) error {
	var interrupted *goja.InterruptedError
	if errors.As(err, &interrupted) {
		if reason, ok := interrupted.Value().(error); ok {
			return reason
		}
		return errExpired
	}
	var thrown *goja.Exception
	if errors.As(err, &thrown) {
		return errors.New(m.describe(thrown.Value()))
	}
	return err
}

func (m *machine) describe(thrown goja.Value) string {
	if object, ok := thrown.(*goja.Object); ok {
		if message := object.Get(messageField); message != nil && !goja.IsUndefined(message) {
			return message.String()
		}
	}
	return thrown.String()
}
