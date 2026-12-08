package engine

import (
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

const (
	osSettingsLifetime = 30 * time.Second
	osSocksKey         = "socks"

	ProxySourceGnome       = "gnome"
	ProxySourceKDE         = "kde"
	ProxySourceEnvironment = "environment"
)

var environmentProxyNames = []string{"HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "https_proxy", "http_proxy", "all_proxy"}

type osSettings struct {
	servers              map[string]string
	bypass               string
	pac                  string
	source               string
	overridesEnvironment bool
}

var osCache struct {
	mu       sync.Mutex
	loadedAt time.Time
	settings osSettings
	found    bool
}

func currentOSSettings() (osSettings, bool) {
	osCache.mu.Lock()
	defer osCache.mu.Unlock()
	if time.Since(osCache.loadedAt) > osSettingsLifetime {
		osCache.settings, osCache.found = readOSSettings()
		osCache.loadedAt = time.Now()
	}
	return osCache.settings, osCache.found
}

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
		settings, found := currentOSSettings()
		if found && settings.overridesEnvironment {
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

func (n *Network) osPicker(settings osSettings) proxyPicker {
	bypassed := splitHosts(strings.ReplaceAll(settings.bypass, ";", ","))
	if settings.pac != "" {
		if pick, err := n.pacFor(settings.pac); err == nil {
			return sourced(bypassing(pick, bypassed), settings.source)
		}
	}
	return sourced(bypassing(serverPicker(settings.servers), bypassed), settings.source)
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
	for _, key := range []string{scheme, osSocksKey} {
		if address := servers[key]; address != "" {
			return withSocksScheme(key, address), true
		}
	}
	return "", false
}

func withSocksScheme(key, address string) string {
	if key == osSocksKey && !strings.Contains(address, "://") {
		return "socks5://" + address
	}
	return address
}
