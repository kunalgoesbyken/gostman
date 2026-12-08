package engine

import (
	"context"
	"errors"
	"net"
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

var errDatagramProxied = errors.New("a proxy cannot carry UDP")

func isDatagram(network string) bool {
	return strings.HasPrefix(network, "udp")
}

func ambientProxy(level string) bool {
	return level == ProxyLevelSystem || level == ProxyLevelApp
}

func (n *Network) datagram(ctx context.Context, use *ProxyUse, via *url.URL, network, address string) (net.Conn, error) {
	if via != nil {
		if err := use.allowDatagram(address); err != nil {
			return nil, err
		}
	}
	return n.dialFunc(false)(ctx, network, address)
}

func (u *ProxyUse) allowDatagram(address string) error {
	decision := u.Decision()
	if decision == nil {
		return nil
	}
	if !ambientProxy(decision.Level) {
		host, _, _ := net.SplitHostPort(address)
		return locales.Caused(locales.EngineProxyDatagramRefused, locales.Params{"via": decision.Via, "where": decision.where(), "host": host}, errDatagramProxied)
	}
	u.note(decision.datagramDirect())
	return nil
}

func (d ProxyDecision) datagramDirect() ProxyDecision {
	d.Reason, d.Via, d.Matched = ProxyReasonDatagram, "", ""
	return d.worded()
}
