package engine

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/url"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	ProbeDirect  = "direct"
	ProbeProxy   = "proxy"
	ProbeSignIn  = "signin"
	ProbeRefused = "refused"
	ProbeTunnel  = "tunnel"
	ProbeReady   = "ready"
	ProbeInvalid = "invalid"

	probeLimit = 15 * time.Second
)

type ProxyProbe struct {
	Decision  *ProxyDecision   `json:"decision,omitempty"`
	Stage     string           `json:"stage"`
	Failed    bool             `json:"failed,omitempty"`
	ReachMs   int64            `json:"reachMs,omitempty"`
	TunnelMs  int64            `json:"tunnelMs,omitempty"`
	Status    int              `json:"status,omitempty"`
	Text      string           `json:"text"`
	Localized *locales.Message `json:"localized,omitempty"`
}

type tunnelRefusal struct {
	via     string
	address string
	status  string
	code    int
	offered []string
}

func (e *tunnelRefusal) Error() string {
	return "the proxy " + e.via + " refused the tunnel to " + e.address + ": " + e.status
}

func (p Policy) TestProxy(ctx context.Context, setting Proxy, target, variables string) ProxyProbe {
	ctx, cancel := context.WithTimeout(ctx, probeLimit)
	defer cancel()
	request, use, err := p.probeSetup(ctx, setting, target, variables)
	if err != nil {
		return probeOf(ProbeInvalid, true, locales.Find(err))
	}
	if p.BlockPrivate {
		said := locales.New(locales.EngineProxyProbeDirect, locales.Params{"host": request.URL.Hostname(), "decision": locales.New(proxyWhy[ProxyWithheldHosted], nil)})
		return probeOf(ProbeDirect, false, &said)
	}
	verdict, err := p.network().verdictFor(use, request)
	if err != nil {
		return probeOf(ProbeInvalid, true, locales.Find(err))
	}
	probe := ProxyProbe{Decision: use.Decision()}
	if verdict.via == nil {
		return probe.said(ProbeDirect, false, locales.New(locales.EngineProxyProbeDirect, locales.Params{"host": request.URL.Hostname(), "decision": probe.Decision.Text}))
	}
	return p.reach(ctx, probe, verdict.via, request.URL, use)
}

func (p Policy) probeSetup(ctx context.Context, setting Proxy, target, variables string) (*http.Request, *ProxyUse, error) {
	expansion, err := NewExpansion(variables)
	if err != nil {
		return nil, nil, err
	}
	address, err := url.Parse(expansion.Text(target))
	if err != nil || address.Hostname() == "" {
		return nil, nil, locales.Errorf(locales.EngineProxyProbeTarget, nil)
	}
	use, err := p.NewProxyUse(Options{Proxy: setting}, nil, expansion)
	if err != nil {
		return nil, nil, err
	}
	if withheld := use.choice.Withheld; withheld != "" {
		return nil, nil, locales.Errorf(locales.EngineProxyProbeWithheld, locales.Params{"why": locales.New(proxyWhy[withheld], nil)})
	}
	return (&http.Request{URL: address}).WithContext(ctx), use, nil
}

func (p Policy) reach(ctx context.Context, probe ProxyProbe, via, target *url.URL, use *ProxyUse) ProxyProbe {
	started := time.Now()
	network := p.network()
	conn, err := network.reachProxy(ctx, via)
	probe.ReachMs = time.Since(started).Milliseconds()
	params := locales.Params{"via": maskedAddress(via), "reach": probe.ReachMs, "target": targetAddress(target)}
	if err != nil {
		params["detail"] = err.Error()
		return probe.said(ProbeProxy, true, locales.New(locales.EngineProxyProbeUnreachable, params))
	}
	if conn != nil {
		defer conn.Close()
	}
	return network.openTunnel(ctx, probe, conn, via, params, use)
}

func (n *Network) reachProxy(ctx context.Context, via *url.URL) (net.Conn, error) {
	if via.Scheme == "socks5" || via.Scheme == "socks5h" {
		return dialer.DialContext(ctx, "tcp", net.JoinHostPort(via.Hostname(), via.Port()))
	}
	return n.dialProxy(ctx, via)
}

func (n *Network) openTunnel(ctx context.Context, probe ProxyProbe, conn net.Conn, via *url.URL, params locales.Params, use *ProxyUse) ProxyProbe {
	started := time.Now()
	address := params["target"].(string)
	var err error
	if via.Scheme == "socks5" || via.Scheme == "socks5h" {
		var opened net.Conn
		if opened, err = socksDial(ctx, via, address); opened != nil {
			opened.Close()
		}
	} else {
		err = n.connectOver(ctx, conn, via, address, use)
	}
	probe.TunnelMs = time.Since(started).Milliseconds()
	params["tunnel"] = probe.TunnelMs
	return probe.concluded(err, params, via)
}

func (n *Network) connectOver(ctx context.Context, conn net.Conn, via *url.URL, address string, use *ProxyUse) error {
	tunneled, err := n.connectVia(use.attach(ctx), conn, via, address)
	if tunneled != nil {
		tunneled.Close()
	}
	return err
}

func (p ProxyProbe) concluded(err error, params locales.Params, via *url.URL) ProxyProbe {
	var refused *tunnelRefusal
	switch {
	case err == nil && p.Decision.Auth != "":
		params["auth"] = proxyAuthNames[p.Decision.Auth]
		return p.said(ProbeReady, false, locales.New(locales.EngineProxyProbeReadySigned, params))
	case err == nil && via.User != nil:
		params["auth"] = proxyNameBasic
		return p.said(ProbeReady, false, locales.New(locales.EngineProxyProbeReadySigned, params))
	case err == nil:
		return p.said(ProbeReady, false, locales.New(locales.EngineProxyProbeReady, params))
	case errors.As(err, &refused) && refused.code == http.StatusProxyAuthRequired:
		p.Status = refused.code
		return p.said(ProbeSignIn, true, *locales.Find(err))
	case errors.As(err, &refused):
		p.Status, params["status"] = refused.code, refused.status
		return p.said(ProbeRefused, true, locales.New(locales.EngineProxyProbeRefused, params))
	}
	params["detail"] = err.Error()
	return p.said(ProbeTunnel, true, locales.New(locales.EngineProxyProbeFailed, params))
}

func (p ProxyProbe) said(stage string, failed bool, said locales.Message) ProxyProbe {
	p.Stage, p.Failed = stage, failed
	p.Text, p.Localized = said.String(), &said
	return p
}

func probeOf(stage string, failed bool, said *locales.Message) ProxyProbe {
	if said == nil {
		said = &locales.Message{}
	}
	return ProxyProbe{}.said(stage, failed, *said)
}

func targetAddress(target *url.URL) string {
	port := target.Port()
	if port == "" {
		port = defaultPorts[target.Scheme]
	}
	if port == "" {
		port = "443"
	}
	return net.JoinHostPort(target.Hostname(), port)
}
