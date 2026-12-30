package sandbox

import (
	"crypto/rand"
	_ "embed"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/dop251/goja"
	"github.com/kunalgoesbyken/gostman/datafile"
)

//go:embed web.js
var webSource string

const (
	webName  = "web.js"
	hostName = "__web"
)

var webProgram = sync.OnceValues(func() (*goja.Program, error) {
	return goja.Compile(webName, webSource, true)
})

func decodeUTF8(data []byte, fatal, keepBOM bool) (string, bool) {
	if !keepBOM {
		data = []byte(strings.TrimPrefix(string(data), datafile.ByteOrderMark))
	}
	if utf8.Valid(data) {
		return string(data), true
	}
	if fatal {
		return "", false
	}
	var out strings.Builder
	for len(data) > 0 {
		character, size := utf8.DecodeRune(data)
		if character == utf8.RuneError && size == 1 {
			out.WriteRune(utf8.RuneError)
		} else {
			out.WriteRune(character)
		}
		data = data[size:]
	}
	return out.String(), true
}

func bytesOf(vm *goja.Runtime, view goja.Value) []byte {
	data, ok := view.Export().([]byte)
	if !ok {
		panic(vm.NewTypeError("expected a Uint8Array"))
	}
	return data
}

func installWeb(vm *goja.Runtime) error {
	program, err := webProgram()
	if err != nil {
		return fmt.Errorf("the web globals do not compile: %w", err)
	}
	started := time.Now()
	host := map[string]any{
		"encode": func(text string) goja.Value { return vm.ToValue(vm.NewArrayBuffer([]byte(text))) },
		"decode": func(view goja.Value, fatal, keepBOM bool) goja.Value {
			text, valid := decodeUTF8(bytesOf(vm, view), fatal, keepBOM)
			if !valid {
				return goja.Null()
			}
			return vm.ToValue(text)
		},
		"random": func(view goja.Value) {
			if _, err := rand.Read(bytesOf(vm, view)); err != nil {
				panic(vm.NewGoError(err))
			}
		},
		"now":    func() float64 { return float64(time.Since(started).Microseconds()) / 1000 },
		"origin": float64(started.UnixMicro()) / 1000,
		"url":    webURLJSON,
	}
	if err := vm.Set(hostName, host); err != nil {
		return err
	}
	if _, err := vm.RunProgram(program); err != nil {
		return fmt.Errorf("the web globals do not start: %w", err)
	}
	return vm.Set(hostName, goja.Undefined())
}
