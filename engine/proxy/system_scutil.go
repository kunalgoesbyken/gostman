//go:build darwin

package proxy

import (
	"bufio"
	"strings"
)

const (
	scutilArrayMark = "<array>"
	scutilEnabled   = "1"
)

var scutilServers = []struct{ key, scheme string }{{"HTTP", "http"}, {"HTTPS", "https"}, {"SOCKS", SocksKey}}

func parseScutil(output string) (Settings, bool) {
	values, exceptions := scutilValues(output)
	settings := Settings{Servers: map[string]string{}, Bypass: strings.Join(exceptions, ",")}
	for _, server := range scutilServers {
		if values[server.key+"Enable"] == scutilEnabled && values[server.key+"Proxy"] != "" {
			settings.Servers[server.scheme] = values[server.key+"Proxy"] + ":" + values[server.key+"Port"]
		}
	}
	if values["ProxyAutoConfigEnable"] == scutilEnabled {
		settings.PAC = values["ProxyAutoConfigURLString"]
	}
	return settings, len(settings.Servers) > 0 || settings.PAC != ""
}

func scutilValues(output string) (map[string]string, []string) {
	values := map[string]string{}
	var exceptions []string
	inExceptions := false
	scanner := bufio.NewScanner(strings.NewReader(output))
	for scanner.Scan() {
		key, value, found := strings.Cut(strings.TrimSpace(scanner.Text()), " : ")
		switch {
		case !found:
			inExceptions = inExceptions && strings.TrimSpace(scanner.Text()) != "}"
		case key == "ExceptionsList":
			inExceptions = value == scutilArrayMark+" {"
		case inExceptions:
			exceptions = append(exceptions, value)
		default:
			values[key] = value
		}
	}
	return values, exceptions
}
