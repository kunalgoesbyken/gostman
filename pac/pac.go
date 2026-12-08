package pac

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/url"
	"strings"
	"time"

	"github.com/dop251/goja"
)

const (
	entryPoint      = "FindProxyForURL"
	evaluationLimit = 5 * time.Second
	lookupLimit     = 2 * time.Second
	lookupBudget    = 8
	probeAddress    = "192.0.2.1:9"
	directKeyword   = "DIRECT"
	entrySeparator  = ";"
	wildcardAny     = '*'
	wildcardOne     = '?'
)

var (
	ErrNoEntryPoint = errors.New("the script does not define FindProxyForURL")
	ErrBadResult    = errors.New("FindProxyForURL returned something other than a list of DIRECT, PROXY and SOCKS entries")
	ErrTimedOut     = errors.New("the script ran longer than the time limit")
)

var schemes = map[string]string{"PROXY": "http", "HTTP": "http", "HTTPS": "https", "SOCKS": "socks5", "SOCKS5": "socks5"}

type Entry struct {
	Direct  bool
	Scheme  string
	Address string
}

type Resolver interface {
	LookupIP(ctx context.Context, host string) ([]net.IP, error)
}

type systemResolver struct{}

func (systemResolver) LookupIP(ctx context.Context, host string) ([]net.IP, error) {
	return net.DefaultResolver.LookupIP(ctx, "ip4", host)
}

type Script struct {
	program  *goja.Program
	resolver Resolver
}

func Compile(source string, resolver Resolver) (*Script, error) {
	program, err := goja.Compile("proxy.pac", source, false)
	if err != nil {
		return nil, err
	}
	if resolver == nil {
		resolver = systemResolver{}
	}
	return &Script{program: program, resolver: resolver}, nil
}

func (s *Script) Find(ctx context.Context, target *url.URL) ([]Entry, error) {
	ctx, cancel := context.WithTimeout(ctx, evaluationLimit)
	defer cancel()
	vm := goja.New()
	if err := newHelpers(ctx, vm, s.resolver); err != nil {
		return nil, err
	}
	stop := context.AfterFunc(ctx, func() { vm.Interrupt(ErrTimedOut) })
	defer stop()
	if _, err := vm.RunProgram(s.program); err != nil {
		return nil, described(err)
	}
	find, ok := goja.AssertFunction(vm.Get(entryPoint))
	if !ok {
		return nil, ErrNoEntryPoint
	}
	value, err := find(goja.Undefined(), vm.ToValue(scriptURL(target)), vm.ToValue(strings.ToLower(target.Hostname())))
	if err != nil {
		return nil, described(err)
	}
	return parseResult(value.String())
}

func described(err error) error {
	var interrupted *goja.InterruptedError
	if errors.As(err, &interrupted) {
		return ErrTimedOut
	}
	return err
}

func parseResult(result string) ([]Entry, error) {
	var entries []Entry
	for _, item := range strings.Split(result, entrySeparator) {
		fields := strings.Fields(item)
		if len(fields) == 0 {
			continue
		}
		keyword := strings.ToUpper(fields[0])
		if keyword == directKeyword {
			entries = append(entries, Entry{Direct: true})
			continue
		}
		scheme, known := schemes[keyword]
		if known && len(fields) == 2 {
			entries = append(entries, Entry{Scheme: scheme, Address: fields[1]})
		}
	}
	if len(entries) == 0 {
		return nil, fmt.Errorf("%w: %q", ErrBadResult, result)
	}
	return entries, nil
}

func scriptURL(target *url.URL) string {
	shown := url.URL{Scheme: target.Scheme, Host: target.Host, Path: target.Path, RawQuery: target.RawQuery}
	if shown.Scheme == "https" || shown.Scheme == "wss" {
		shown.Path, shown.RawQuery = "/", ""
	}
	return shown.String()
}
