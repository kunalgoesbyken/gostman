package engine

import (
	"bufio"
	"context"
	"crypto/tls"
	"encoding/base64"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"time"

	"golang.org/x/net/proxy"
)

const headerProxyAuthorization = "Proxy-Authorization"

type bufferedConn struct {
	net.Conn
	reader *bufio.Reader
}

func (c bufferedConn) Read(buffer []byte) (int, error) {
	return c.reader.Read(buffer)
}

func proxyScheme(secure bool) string {
	if secure {
		return "https"
	}
	return "http"
}

func (p Policy) DialerFor(secure bool, profile Profile, use *ProxyUse) func(ctx context.Context, network, address string) (net.Conn, error) {
	scheme := proxyScheme(secure)
	connect := p.network().shapedFor(func(ctx context.Context, network, address string) (net.Conn, error) {
		if p.BlockPrivate {
			return p.network().dialFunc(true)(ctx, network, address)
		}
		via, err := p.network().proxyAddress(ctx, use, scheme, address)
		if err != nil {
			return nil, err
		}
		if isDatagram(network) {
			return p.network().datagram(ctx, use, via, network, address)
		}
		if via == nil {
			return p.network().dialFunc(false)(ctx, network, address)
		}
		return p.network().tunnel(use.attach(ctx), via, address)
	}, profile.normalized())
	return func(ctx context.Context, network, address string) (net.Conn, error) {
		host, _, err := net.SplitHostPort(address)
		if err != nil {
			return nil, err
		}
		if err := p.refusal(host); err != nil {
			return nil, err
		}
		if err := p.dialFate(profile); err != nil {
			return nil, err
		}
		conn, err := connect(ctx, network, address)
		if err != nil {
			if source := p.network().errorSource(use); source != "" {
				return nil, &proxySourceError{source, err}
			}
		}
		return conn, err
	}
}

func (n *Network) proxyAddress(ctx context.Context, use *ProxyUse, scheme, address string) (*url.URL, error) {
	request := (&http.Request{URL: &url.URL{Scheme: scheme, Host: address}}).WithContext(ctx)
	verdict, err := n.verdictFor(use, request)
	return verdict.via, err
}

func (n *Network) tunnel(ctx context.Context, via *url.URL, address string) (net.Conn, error) {
	if via.Scheme == "socks5" || via.Scheme == "socks5h" {
		return socksDial(ctx, via, address)
	}
	conn, err := n.dialProxy(ctx, via)
	if err != nil {
		return nil, &net.OpError{Op: "proxyconnect", Net: "tcp", Err: err}
	}
	header, err := n.tunnelHeader(ctx, via, address)
	if err != nil {
		conn.Close()
		return nil, err
	}
	tunneled, err := connect(ctx, conn, via, address, header)
	if err != nil {
		conn.Close()
		return nil, err
	}
	return tunneled, nil
}

func (n *Network) dialProxy(ctx context.Context, via *url.URL) (net.Conn, error) {
	conn, err := dialer.DialContext(ctx, "tcp", net.JoinHostPort(via.Hostname(), proxyPort(via)))
	if err != nil || via.Scheme != "https" {
		return conn, err
	}
	secured := tls.Client(conn, &tls.Config{ServerName: via.Hostname(), RootCAs: n.roots})
	if err := secured.HandshakeContext(ctx); err != nil {
		conn.Close()
		return nil, err
	}
	return secured, nil
}

func proxyPort(via *url.URL) string {
	if port := via.Port(); port != "" {
		return port
	}
	if via.Scheme == "https" {
		return "443"
	}
	return "80"
}

func (n *Network) tunnelHeader(ctx context.Context, via *url.URL, address string) (http.Header, error) {
	header, err := n.connectHeader(ctx, via, address)
	if header != nil || err != nil || via.User == nil {
		return header, err
	}
	password, _ := via.User.Password()
	credentials := base64.StdEncoding.EncodeToString([]byte(via.User.Username() + ":" + password))
	return http.Header{headerProxyAuthorization: {"Basic " + credentials}}, nil
}

func connect(ctx context.Context, conn net.Conn, via *url.URL, address string, header http.Header) (net.Conn, error) {
	stop := context.AfterFunc(ctx, func() { conn.SetDeadline(time.Unix(1, 0)) })
	defer stop()
	request := &http.Request{Method: http.MethodConnect, URL: &url.URL{Opaque: address}, Host: address, Header: header}
	if request.Header == nil {
		request.Header = http.Header{}
	}
	if err := request.Write(conn); err != nil {
		return nil, err
	}
	reader := bufio.NewReader(conn)
	response, err := http.ReadResponse(reader, request)
	if err != nil {
		return nil, fmt.Errorf("the proxy %s did not answer the tunnel request: %w", via.Host, err)
	}
	if response.StatusCode != http.StatusOK {
		return nil, &tunnelRefusal{via: via.Host, address: address, status: response.Status, code: response.StatusCode}
	}
	conn.SetDeadline(time.Time{})
	return bufferedConn{conn, reader}, nil
}

func socksDial(ctx context.Context, via *url.URL, address string) (net.Conn, error) {
	socks, err := proxy.FromURL(via, dialer)
	if err != nil {
		return nil, err
	}
	return socks.(proxy.ContextDialer).DialContext(ctx, "tcp", address)
}
