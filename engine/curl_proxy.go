package engine

import (
	"net/url"
	"strings"
)

type curlProxy struct {
	address string
	given   bool
	user    string
	bypass  string
	auth    string
}

func (c *curlProxy) apply(kind, value string) {
	switch kind {
	case "proxy":
		c.address, c.given = value, true
	case "socks5":
		c.address, c.given = "socks5://"+value, true
	case "socks5h":
		c.address, c.given = "socks5h://"+value, true
	case "proxy-user":
		c.user = value
	case "noproxy":
		c.bypass = value
	case "proxy-negotiate":
		c.auth = ProxyAuthNegotiate
	case "proxy-ntlm":
		c.auth = ProxyAuthNTLM
	}
}

func (c curlProxy) setting() Proxy {
	switch {
	case strings.TrimSpace(c.bypass) == ProxyBypassAll, c.given && strings.TrimSpace(c.address) == "":
		return Proxy{Mode: ProxyNone}
	case !c.given:
		return Proxy{}
	}
	return Proxy{Mode: ProxyCustom, URL: withProxyUser(c.address, c.user), Bypass: c.bypass, Auth: c.auth}
}

func withProxyUser(address, credentials string) string {
	name, password, found := strings.Cut(credentials, ":")
	if name == "" || strings.Contains(address, "@") {
		return address
	}
	user := url.User(name)
	if found {
		user = url.UserPassword(name, password)
	}
	scheme, rest, hasScheme := strings.Cut(address, "://")
	if !hasScheme {
		return user.String() + "@" + address
	}
	return scheme + "://" + user.String() + "@" + rest
}
