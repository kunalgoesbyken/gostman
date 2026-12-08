package importer

import (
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
	switch proxy.Auth {
	case engine.ProxyAuthNegotiate:
		arguments = append(arguments, "--proxy-negotiate --proxy-user "+s.quote(":"))
	case engine.ProxyAuthNTLM:
		arguments = append(arguments, "--proxy-ntlm")
	}
	return arguments
}

func (s *curlScript) hidingPassword(address string) string {
	before, password, after, found := engine.ProxyPassword(address)
	if !found {
		return address
	}
	return before + s.secret("PROXY_PASSWORD", password) + after
}
