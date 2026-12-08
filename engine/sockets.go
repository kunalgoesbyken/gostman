package engine

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/url"
)

type socketScheme struct {
	port   string
	secure bool
}

var socketSchemes = map[string]socketScheme{
	"mqtt":  {port: "1883"},
	"mqtts": {port: "8883", secure: true},
}

var errSocketsUntrusted = errors.New("this folder is not trusted, so it cannot open a raw TCP connection; trust the folder first")

func IsSocketScheme(scheme string) bool {
	_, found := socketSchemes[scheme]
	return found
}

func (p Policy) DialSocket(ctx context.Context, address string) (net.Conn, error) {
	if !p.RawSockets {
		return nil, errSocketsUntrusted
	}
	target, err := url.Parse(address)
	if err != nil || !IsSocketScheme(target.Scheme) || target.Hostname() == "" {
		return nil, fmt.Errorf("%q is not a broker address, write it as mqtt://host:1883 or mqtts://host:8883", address)
	}
	scheme := socketSchemes[target.Scheme]
	port := target.Port()
	if port == "" {
		port = scheme.port
	}
	hostPort := net.JoinHostPort(target.Hostname(), port)
	if scheme.secure {
		return p.dialTLS(ctx, hostPort)
	}
	return p.Dialer(false)(ctx, hostPort)
}

func (p Policy) dialTLS(ctx context.Context, address string) (net.Conn, error) {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	conn, err := p.Dialer(true)(ctx, address)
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
