//go:build linux

package proxy

import (
	"net"
	"net/url"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/datafile"
)

const (
	gnomeSchema      = "org.gnome.system.proxy"
	gnomeModeManual  = "manual"
	gnomeModeAuto    = "auto"
	kdeProxySection  = "Proxy Settings"
	kdeTypeManual    = "1"
	kdeTypePAC       = "2"
	kdeDesktopName   = "KDE"
	desktopListSplit = ":"
)

var gnomeServers = []struct{ schema, scheme string }{
	{gnomeSchema + ".http", "http"},
	{gnomeSchema + ".https", "https"},
	{gnomeSchema + ".socks", SocksKey},
}

var kdeServers = []struct{ key, scheme string }{
	{"httpProxy", "http"},
	{"httpsProxy", "https"},
	{"socksProxy", SocksKey},
}

func kdeNamed(desktop string) bool {
	for _, name := range strings.Split(desktop, desktopListSplit) {
		if strings.EqualFold(strings.TrimSpace(name), kdeDesktopName) {
			return true
		}
	}
	return false
}

func quotedStrings(text string) []string {
	var found []string
	for i := 0; i < len(text); i++ {
		quote := text[i]
		if quote != '\'' && quote != '"' {
			continue
		}
		var current strings.Builder
		for i++; i < len(text) && text[i] != quote; i++ {
			if text[i] == '\\' && i+1 < len(text) {
				i++
			}
			current.WriteByte(text[i])
		}
		found = append(found, current.String())
	}
	return found
}

func firstQuoted(text string) string {
	if found := quotedStrings(text); len(found) > 0 {
		return found[0]
	}
	return ""
}

func gsettingsValues(output string) map[string]string {
	values := map[string]string{}
	for _, line := range strings.Split(output, "\n") {
		schema, rest, _ := strings.Cut(strings.TrimSpace(line), " ")
		key, value, _ := strings.Cut(strings.TrimSpace(rest), " ")
		values[schema+" "+key] = strings.TrimSpace(value)
	}
	return values
}

func gnomePort(value string) string {
	number, err := strconv.Atoi(strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(value), "uint32")))
	if err != nil || number < 1 || number > 65535 {
		return ""
	}
	return strconv.Itoa(number)
}

func gnomeAddress(values map[string]string, schema string, user *url.Userinfo) string {
	host, port := firstQuoted(values[schema+" host"]), gnomePort(values[schema+" port"])
	if host == "" || port == "" {
		return ""
	}
	if user == nil || schema == gnomeSchema+".socks" {
		return net.JoinHostPort(host, port)
	}
	return (&url.URL{Scheme: "http", User: user, Host: net.JoinHostPort(host, port)}).String()
}

func gnomeLogin(values map[string]string) *url.Userinfo {
	schema := gnomeSchema + ".http"
	name := firstQuoted(values[schema+" authentication-user"])
	if values[schema+" use-authentication"] != "true" || name == "" {
		return nil
	}
	return url.UserPassword(name, firstQuoted(values[schema+" authentication-password"]))
}

func parseGnome(output string) (Settings, bool) {
	values := gsettingsValues(output)
	settings := Settings{Servers: map[string]string{}, Source: SourceGnome}
	switch firstQuoted(values[gnomeSchema+" mode"]) {
	case gnomeModeManual:
		login := gnomeLogin(values)
		for _, server := range gnomeServers {
			if address := gnomeAddress(values, server.schema, login); address != "" {
				settings.Servers[server.scheme] = address
			}
		}
		settings.Bypass = strings.Join(quotedStrings(values[gnomeSchema+" ignore-hosts"]), ",")
	case gnomeModeAuto:
		settings.PAC = firstQuoted(values[gnomeSchema+" autoconfig-url"])
	}
	return settings, len(settings.Servers) > 0 || settings.PAC != ""
}

func kdeValues(content string) map[string]string {
	values := map[string]string{}
	inSection := false
	for _, line := range strings.Split(strings.TrimPrefix(content, datafile.ByteOrderMark), "\n") {
		line = strings.TrimSpace(line)
		switch {
		case strings.HasPrefix(line, "["):
			section, _, _ := strings.Cut(strings.TrimPrefix(line, "["), "]")
			inSection = section == kdeProxySection
		case inSection && !strings.HasPrefix(line, "#") && !strings.HasPrefix(line, ";"):
			key, value, found := strings.Cut(line, "=")
			if found {
				name, _, _ := strings.Cut(strings.TrimSpace(key), "[")
				values[name] = strings.TrimSpace(value)
			}
		}
	}
	return values
}

func kdeAddress(value string) string {
	address := strings.TrimSpace(value)
	if head, port, spaced := cutLast(address, " "); spaced {
		address = strings.TrimSpace(head) + ":" + strings.TrimSpace(port)
	}
	scheme, rest, hasScheme := strings.Cut(address, "://")
	if hasScheme && strings.EqualFold(scheme, "socks") {
		return "socks5://" + rest
	}
	return address
}

func cutLast(text, separator string) (string, string, bool) {
	index := strings.LastIndex(text, separator)
	if index < 0 {
		return text, "", false
	}
	return text[:index], text[index+len(separator):], true
}

func parseKDE(content string) (Settings, bool) {
	values := kdeValues(content)
	settings := Settings{Servers: map[string]string{}, Source: SourceKDE}
	if strings.EqualFold(values["ReversedException"], "true") {
		return settings, false
	}
	switch values["ProxyType"] {
	case kdeTypeManual:
		for _, server := range kdeServers {
			if address := kdeAddress(values[server.key]); address != "" {
				settings.Servers[server.scheme] = address
			}
		}
		settings.Bypass = values["NoProxyFor"]
	case kdeTypePAC:
		settings.PAC = values["Proxy Config Script"]
	}
	return settings, len(settings.Servers) > 0 || settings.PAC != ""
}
