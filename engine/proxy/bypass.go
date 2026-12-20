package proxy

import (
	"net/netip"
	"path"
	"strings"
)

const (
	BypassAll        = "*"
	localHostPattern = "<local>"
)

func SplitHosts(list string) []string {
	var hosts []string
	for _, entry := range strings.Split(list, ",") {
		if host := strings.ToLower(strings.TrimSpace(entry)); host != "" {
			hosts = append(hosts, host)
		}
	}
	return hosts
}

func MatchingPattern(patterns []string, host string) (string, bool) {
	for _, pattern := range patterns {
		if HostMatches(pattern, host) {
			return pattern, true
		}
	}
	return "", false
}

func HostMatches(pattern, host string) bool {
	switch {
	case pattern == localHostPattern:
		return !strings.Contains(host, ".")
	case pattern == BypassAll:
		return true
	case strings.Contains(pattern, BypassAll) && !strings.HasPrefix(pattern, BypassAll):
		matched, _ := path.Match(pattern, host)
		return matched
	case isAddress(host):
		return addressMatches(pattern, host)
	case strings.HasPrefix(pattern, "*"):
		return strings.HasSuffix(host, pattern[1:])
	case strings.HasPrefix(pattern, "."):
		return strings.HasSuffix(host, pattern) || host == pattern[1:]
	}
	return pattern == host
}

func addressMatches(pattern, host string) bool {
	if prefix, err := netip.ParsePrefix(pattern); err == nil {
		address, _ := netip.ParseAddr(host)
		return prefix.Contains(address)
	}
	return pattern == host
}

func isAddress(host string) bool {
	_, err := netip.ParseAddr(host)
	return err == nil
}
