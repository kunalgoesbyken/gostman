package engine

import (
	"net/http"
	"os"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine/proxy"
)

const ProxySourceEnvironment = "environment"

var environmentProxyNames = []string{"HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "https_proxy", "http_proxy", "all_proxy"}

func environmentProxySet() bool {
	for _, name := range environmentProxyNames {
		if os.Getenv(name) != "" {
			return true
		}
	}
	return false
}

func (n *Network) systemPicker() proxyPicker {
	return func(request *http.Request) (proxyVerdict, error) {
		settings, found := proxy.Current()
		if found && settings.OverridesEnvironment {
			return n.osPicker(settings)(request)
		}
		if environmentProxySet() {
			return environmentVerdict(request)
		}
		if !found {
			return direct(ProxyReasonSystemDirect), nil
		}
		return n.osPicker(settings)(request)
	}
}

func environmentVerdict(request *http.Request) (proxyVerdict, error) {
	via, err := http.ProxyFromEnvironment(request)
	if err != nil || via == nil {
		return direct(ProxyReasonSystemDirect), err
	}
	return proxyVerdict{via: via, reason: ProxyReasonProxy, source: ProxySourceEnvironment}, nil
}

func (n *Network) osPicker(settings proxy.Settings) proxyPicker {
	bypassed := proxy.SplitHosts(strings.ReplaceAll(settings.Bypass, ";", ","))
	if settings.PAC != "" {
		if pick, err := n.pacFor(settings.PAC); err == nil {
			return sourced(bypassing(pick, bypassed), settings.Source)
		}
	}
	return sourced(bypassing(serverPicker(settings.Servers), bypassed), settings.Source)
}

func sourced(inner proxyPicker, source string) proxyPicker {
	return func(request *http.Request) (proxyVerdict, error) {
		verdict, err := inner(request)
		verdict.source = source
		return verdict, err
	}
}

func serverPicker(servers map[string]string) proxyPicker {
	return func(request *http.Request) (proxyVerdict, error) {
		address, found := serverFor(servers, request.URL.Scheme)
		if !found {
			return direct(ProxyReasonSystemDirect), nil
		}
		via, err := parseProxyAddress(address)
		if err != nil {
			return proxyVerdict{}, err
		}
		return proxyVerdict{via: via, reason: ProxyReasonProxy}, nil
	}
}

func serverFor(servers map[string]string, scheme string) (string, bool) {
	for _, key := range []string{scheme, proxy.SocksKey} {
		if address := servers[key]; address != "" {
			return withSocksScheme(key, address), true
		}
	}
	return "", false
}

func withSocksScheme(key, address string) string {
	if key == proxy.SocksKey && !strings.Contains(address, "://") {
		return "socks5://" + address
	}
	return address
}
