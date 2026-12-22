package importer

import (
	"github.com/kunalgoesbyken/gostman/engine"
)

func (s *curlScript) proxy(proxy engine.Proxy) *engine.PreparedProxy {
	switch proxy.Mode {
	case engine.ProxyNone:
		return &engine.PreparedProxy{Mode: engine.ProxyNone}
	case engine.ProxyCustom:
		return &engine.PreparedProxy{Mode: engine.ProxyCustom, Address: s.hidingPassword(proxy.URL), Bypass: proxy.Bypass, Auth: proxy.Auth}
	}
	return nil
}

func (s *curlScript) hidingPassword(address string) string {
	before, password, after, found := engine.ProxyPassword(address)
	if !found {
		return address
	}
	return before + s.secret("PROXY_PASSWORD", password) + after
}
