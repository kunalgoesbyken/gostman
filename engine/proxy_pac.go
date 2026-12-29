package engine

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/pac"
)

const (
	pacMaxBytes   = 1 << 20
	pacFetchLimit = 10 * time.Second
	pacProbeLimit = 2 * time.Second
	pacLifetime   = 5 * time.Minute
)

var errPACTooLarge = errors.New("the script is larger than 1 MB")

type pacEntry struct {
	script  *pac.Script
	fetched time.Time
}

func (n *Network) pacFor(address string) (proxyPicker, error) {
	target, err := url.Parse(address)
	if err != nil || (target.Scheme != "http" && target.Scheme != "https") || target.Host == "" {
		return nil, locales.Errorf(locales.EngineProxyPacAddress, locales.Params{"address": address})
	}
	return func(request *http.Request) (proxyVerdict, error) {
		script, err := n.pacScript(request.Context(), address)
		if err != nil {
			return proxyVerdict{}, err
		}
		entries, err := script.Find(request.Context(), request.URL)
		if err != nil {
			return proxyVerdict{}, locales.Wrap(locales.EngineProxyPacFailed, locales.Params{"address": address}, err)
		}
		return pacVerdict(firstReachable(request.Context(), entries))
	}, nil
}

func firstReachable(ctx context.Context, entries []pac.Entry) pac.Entry {
	last := len(entries) - 1
	for _, entry := range entries[:last] {
		if entry.Direct || proxyAnswers(ctx, entry.Address) {
			return entry
		}
	}
	return entries[last]
}

func proxyAnswers(ctx context.Context, address string) bool {
	if _, _, err := net.SplitHostPort(address); err != nil {
		return true
	}
	connection, err := (&net.Dialer{Timeout: pacProbeLimit}).DialContext(ctx, "tcp", address)
	if err != nil {
		return false
	}
	connection.Close()
	return true
}

func pacVerdict(entry pac.Entry) (proxyVerdict, error) {
	if entry.Direct {
		return direct(ProxyReasonPACDirect), nil
	}
	via, err := parseProxyAddress(entry.Scheme + "://" + entry.Address)
	if err != nil {
		return proxyVerdict{}, err
	}
	return proxyVerdict{via: via, reason: ProxyReasonProxy}, nil
}

func (n *Network) pacScript(ctx context.Context, address string) (*pac.Script, error) {
	if script, fresh := n.freshPAC(address); fresh {
		return script, nil
	}
	flight := n.pacFlights.DoChan(address, func() (any, error) {
		return n.refreshPAC(context.WithoutCancel(ctx), address)
	})
	select {
	case result := <-flight:
		if result.Err != nil {
			return nil, result.Err
		}
		return result.Val.(*pac.Script), nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func (n *Network) freshPAC(address string) (*pac.Script, bool) {
	n.pacMu.Lock()
	defer n.pacMu.Unlock()
	known, found := n.pacs.Get(address)
	if !found || time.Since(known.fetched) >= pacLifetime {
		return nil, false
	}
	return known.script, true
}

func (n *Network) refreshPAC(ctx context.Context, address string) (*pac.Script, error) {
	script, err := n.fetchPAC(ctx, address)
	n.pacMu.Lock()
	defer n.pacMu.Unlock()
	known, found := n.pacs.Get(address)
	if err != nil && found {
		known.fetched = time.Now()
		return known.script, nil
	}
	if err != nil {
		return nil, err
	}
	n.pacs.Put(address, &pacEntry{script: script, fetched: time.Now()})
	return script, nil
}

func (n *Network) fetchPAC(ctx context.Context, address string) (*pac.Script, error) {
	source, err := n.readPAC(ctx, address)
	if err != nil {
		return nil, locales.Wrap(locales.EngineProxyPacFetch, locales.Params{"address": address}, err)
	}
	script, err := pac.Compile(source, nil)
	if err != nil {
		return nil, locales.Wrap(locales.EngineProxyPacFailed, locales.Params{"address": address}, err)
	}
	return script, nil
}

func (n *Network) readPAC(ctx context.Context, address string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, pacFetchLimit)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return "", err
	}
	transport := &http.Transport{DialContext: n.dialFunc(false), TLSClientConfig: n.tlsConfig(TLSKey{Certificate: noCertificate})}
	defer transport.CloseIdleConnections()
	response, err := (&http.Client{Transport: transport}).Do(request)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", errors.New(response.Status)
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, pacMaxBytes+1))
	if err != nil || len(body) > pacMaxBytes {
		return "", errPACTooLarge
	}
	return string(body), nil
}
