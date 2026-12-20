//go:build windows

package proxy

import (
	"strings"

	"golang.org/x/sys/windows/registry"
)

const internetSettingsKey = `Software\Microsoft\Windows\CurrentVersion\Internet Settings`

func read() (Settings, bool) {
	key, err := registry.OpenKey(registry.CURRENT_USER, internetSettingsKey, registry.QUERY_VALUE)
	if err != nil {
		return Settings{}, false
	}
	defer key.Close()
	settings := Settings{Servers: map[string]string{}}
	settings.PAC, _, _ = key.GetStringValue("AutoConfigURL")
	if enabled, _, err := key.GetIntegerValue("ProxyEnable"); err == nil && enabled == 1 {
		server, _, _ := key.GetStringValue("ProxyServer")
		settings.Servers = parseWindowsServers(server)
		settings.Bypass, _, _ = key.GetStringValue("ProxyOverride")
	}
	return settings, len(settings.Servers) > 0 || settings.PAC != ""
}

func parseWindowsServers(list string) map[string]string {
	servers := map[string]string{}
	for _, entry := range strings.Split(list, ";") {
		name, address, named := strings.Cut(strings.TrimSpace(entry), "=")
		switch {
		case entry == "":
		case !named:
			servers["http"], servers["https"] = name, name
		default:
			servers[strings.ToLower(name)] = address
		}
	}
	return servers
}
