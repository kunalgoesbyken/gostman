package importer

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
)

func (s *curlScript) proxyArguments(proxy engine.Proxy) []string {
	switch proxy.Mode {
	case engine.ProxyNone:
		return []string{"--noproxy " + s.quote(engine.ProxyBypassAll)}
	case engine.ProxyCustom:
		return s.customProxyArguments(proxy)
	}
	return nil
}

func (s *curlScript) customProxyArguments(proxy engine.Proxy) []string {
	arguments := []string{"-x " + s.quote(s.hidingPassword(proxy.URL))}
	if proxy.Bypass != "" {
		arguments = append(arguments, "--noproxy "+s.quote(proxy.Bypass))
	}
	if proxy.Negotiate {
		arguments = append(arguments, "--proxy-negotiate --proxy-user "+s.quote(":"))
	}
	return arguments
}

func (s *curlScript) hidingPassword(address string) string {
	scheme, rest, found := strings.Cut(address, "://")
	if !found {
		return address
	}
	authority, path, _ := strings.Cut(rest, "/")
	at := strings.LastIndex(authority, "@")
	if at < 0 {
		return address
	}
	name, password, hasPassword := strings.Cut(authority[:at], ":")
	if !hasPassword {
		return address
	}
	hidden := scheme + "://" + name + ":" + s.secret("PROXY_PASSWORD", password) + authority[at:]
	if path == "" && !strings.HasSuffix(rest, "/") {
		return hidden
	}
	return hidden + "/" + path
}
