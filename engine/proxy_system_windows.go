//go:build windows

package engine

import (
	"strings"

	"golang.org/x/sys/windows/registry"
)

const internetSettingsKey = `Software\Microsoft\Windows\CurrentVersion\Internet Settings`

func readOSSettings() (osSettings, bool) {
	key, err := registry.OpenKey(registry.CURRENT_USER, internetSettingsKey, registry.QUERY_VALUE)
	if err != nil {
		return osSettings{}, false
	}
	defer key.Close()
	settings := osSettings{servers: map[string]string{}}
	settings.pac, _, _ = key.GetStringValue("AutoConfigURL")
	if enabled, _, err := key.GetIntegerValue("ProxyEnable"); err == nil && enabled == 1 {
		server, _, _ := key.GetStringValue("ProxyServer")
		settings.servers = parseWindowsServers(server)
		settings.bypass, _, _ = key.GetStringValue("ProxyOverride")
	}
	return settings, len(settings.servers) > 0 || settings.pac != ""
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
