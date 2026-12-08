package engine

import (
	"context"
	"crypto/tls"
	"net"
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

type socketScheme struct {
	port   string
	secure bool
}

var socketSchemes = map[string]socketScheme{
	"mqtt":  {port: "1883"},
	"mqtts": {port: "8883", secure: true},
}

var errSocketsUntrusted = locales.Errorf(locales.EngineSocketsUntrusted, nil)

func IsSocketScheme(scheme string) bool {
	_, found := socketSchemes[scheme]
	return found
}

func IsSocketAddress(address string) bool {
	scheme, _, found := strings.Cut(strings.TrimSpace(address), "://")
	return found && IsSocketScheme(strings.ToLower(scheme))
}

func (p Policy) DialSocket(ctx context.Context, use *ProxyUse, address string) (net.Conn, error) {
	if !p.RawSockets {
		return nil, errSocketsUntrusted
	}
	target, err := url.Parse(address)
	if err != nil || !IsSocketScheme(target.Scheme) || target.Hostname() == "" {
		return nil, locales.Errorf(locales.EngineSocketsBadAddress, locales.Params{"address": address})
	}
	scheme := socketSchemes[target.Scheme]
	port := target.Port()
	if port == "" {
		port = scheme.port
	}
	hostPort := net.JoinHostPort(target.Hostname(), port)
	if scheme.secure {
		return p.dialTLS(ctx, use, hostPort)
	}
	return p.DialerFor(false, Profile{}, use)(ctx, "tcp", hostPort)
}

func (p Policy) dialTLS(ctx context.Context, use *ProxyUse, address string) (net.Conn, error) {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	conn, err := p.DialerFor(true, Profile{}, use)(ctx, "tcp", address)
	if err != nil {
		return nil, err
	}
	config := p.TLSConfig(host, false)
	config.ServerName = host
	secured := tls.Client(conn, config)
	if err := secured.HandshakeContext(ctx); err != nil {
		conn.Close()
		return nil, p.Advised(host, err)
	}
	return secured, nil
}
