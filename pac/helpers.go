package pac

import (
	"context"
	"net"
	"strings"

	"github.com/dop251/goja"
)

type helpers struct {
	ctx      context.Context
	resolver Resolver
	lookups  int
}

func newHelpers(ctx context.Context, vm *goja.Runtime, resolver Resolver) error {
	h := &helpers{ctx: ctx, resolver: resolver}
	functions := map[string]any{
		"isPlainHostName":     h.isPlainHostName,
		"dnsDomainIs":         strings.HasSuffix,
		"localHostOrDomainIs": h.localHostOrDomainIs,
		"isResolvable":        h.isResolvable,
		"isInNet":             h.isInNet,
		"dnsResolve":          h.dnsResolve,
		"myIpAddress":         h.myIPAddress,
		"dnsDomainLevels":     h.dnsDomainLevels,
		"shExpMatch":          h.shExpMatch,
	}
	for name, function := range functions {
		if err := vm.Set(name, function); err != nil {
			return err
		}
	}
	return nil
}

func (h *helpers) isPlainHostName(host string) bool {
	return !strings.Contains(host, ".")
}

func (h *helpers) localHostOrDomainIs(host, hostdom string) bool {
	return host == hostdom || (h.isPlainHostName(host) && strings.HasPrefix(hostdom, host+"."))
}

func (h *helpers) dnsDomainLevels(host string) int {
	return strings.Count(host, ".")
}

func (h *helpers) address(host string) net.IP {
	if ip := net.ParseIP(host); ip != nil {
		return ip.To4()
	}
	if h.lookups >= lookupBudget {
		return nil
	}
	h.lookups++
	ctx, cancel := context.WithTimeout(h.ctx, lookupLimit)
	defer cancel()
	found, err := h.resolver.LookupIP(ctx, host)
	if err != nil || len(found) == 0 {
		return nil
	}
	return found[0].To4()
}

func (h *helpers) dnsResolve(host string) any {
	if ip := h.address(host); ip != nil {
		return ip.String()
	}
	return nil
}

func (h *helpers) isResolvable(host string) bool {
	return h.address(host) != nil
}

func (h *helpers) isInNet(host, pattern, mask string) bool {
	ip, base, bits := h.address(host), net.ParseIP(pattern).To4(), net.ParseIP(mask).To4()
	if ip == nil || base == nil || bits == nil {
		return false
	}
	for i := range ip {
		if ip[i]&bits[i] != base[i]&bits[i] {
			return false
		}
	}
	return true
}

func (h *helpers) myIPAddress() string {
	conn, err := net.Dial("udp4", probeAddress)
	if err != nil {
		return "127.0.0.1"
	}
	defer conn.Close()
	return conn.LocalAddr().(*net.UDPAddr).IP.String()
}

func (h *helpers) shExpMatch(text, pattern string) bool {
	return wildcardMatch(text, pattern)
}

func wildcardMatch(text, pattern string) bool {
	var textAt, patternAt, starAt, resumeAt int
	starAt = -1
	for textAt < len(text) {
		switch {
		case patternAt < len(pattern) && pattern[patternAt] == wildcardAny:
			starAt, resumeAt = patternAt, textAt
			patternAt++
		case patternAt < len(pattern) && (pattern[patternAt] == wildcardOne || pattern[patternAt] == text[textAt]):
			patternAt++
			textAt++
		case starAt >= 0:
			resumeAt++
			textAt, patternAt = resumeAt, starAt+1
		default:
			return false
		}
	}
	for patternAt < len(pattern) && pattern[patternAt] == wildcardAny {
		patternAt++
	}
	return patternAt == len(pattern)
}
