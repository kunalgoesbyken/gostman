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
)

var environmentProxyNames = []string{"HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "https_proxy", "http_proxy", "all_proxy"}

type osSettings struct {
	servers map[string]string
	bypass  string
	pac     string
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
		if environmentProxySet() {
			return environmentVerdict(request)
		}
		settings, found := currentOSSettings()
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
	return proxyVerdict{via: via, reason: ProxyReasonProxy}, nil
}

func (n *Network) osPicker(settings osSettings) proxyPicker {
	bypassed := splitHosts(strings.ReplaceAll(settings.bypass, ";", ","))
	if settings.pac != "" {
		if pick, err := n.pacFor(settings.pac); err == nil {
			return bypassing(pick, bypassed)
		}
	}
	return bypassing(serverPicker(settings.servers), bypassed)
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
