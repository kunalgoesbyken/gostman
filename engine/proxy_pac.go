package engine

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/pac"
)

const (
	pacMaxBytes   = 1 << 20
	pacFetchLimit = 10 * time.Second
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
		return pacVerdict(entries[0])
	}, nil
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
	n.pacMu.Lock()
	defer n.pacMu.Unlock()
	known, found := n.pacs[address]
	if found && time.Since(known.fetched) < pacLifetime {
		return known.script, nil
	}
	script, err := n.fetchPAC(ctx, address)
	if err != nil && found {
		return known.script, nil
	}
	if err != nil {
		return nil, err
	}
	n.pacs[address] = &pacEntry{script: script, fetched: time.Now()}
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
	transport := &http.Transport{DialContext: n.dialFunc(false), TLSClientConfig: n.tlsConfig(transportKey{certificate: noCertificate})}
	defer transport.CloseIdleConnections()
	response, err := (&http.Client{Transport: transport}).Do(request)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return "", &http.ProtocolError{ErrorString: response.Status}
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, pacMaxBytes+1))
	if err != nil || len(body) > pacMaxBytes {
		return "", errPACTooLarge
	}
	return string(body), nil
}
