package importer

import (
	"net"
	"strings"
)

const (
	hostHeader     = "Host"
	secureScheme   = "https"
	plainScheme    = "http"
	plainPort      = "80"
	securePort     = "443"
	localSuffix    = ".localhost"
	originFormMark = "/"
)

func hostHeaderValue(headers []row) (string, bool) {
	for _, header := range headers {
		if strings.EqualFold(header.Key, hostHeader) && strings.TrimSpace(header.Value) != "" {
			return strings.TrimSpace(header.Value), true
		}
	}
	return "", false
}

func isOriginForm(target string) bool {
	return strings.HasPrefix(target, originFormMark)
}

func addressFromHost(host, target string) string {
	name, port, err := net.SplitHostPort(host)
	if err != nil {
		name, port = strings.Trim(host, "[]"), ""
		if strings.HasPrefix(host, "[") {
			host = "[" + name + "]"
		}
	} else if strings.Contains(name, ":") {
		host = "[" + name + "]:" + port
	}
	scheme := secureScheme
	if port == plainPort || isLoopbackName(name) {
		scheme = plainScheme
	}
	if port == plainPort || port == securePort {
		host = strings.TrimSuffix(host, ":"+port)
	}
	return scheme + "://" + host + target
}

func isLoopbackName(name string) bool {
	lower := strings.ToLower(name)
	if lower == localhostAddress || strings.HasSuffix(lower, localSuffix) {
		return true
	}
	ip := net.ParseIP(lower)
	return ip != nil && ip.IsLoopback()
}
