package pac

import (
	"cmp"
	"context"
	"net"
	"slices"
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
		"weekdayRange":        weekdayRange,
		"dateRange":           dateRange,
		"timeRange":           timeRange,
		"isResolvableEx":      h.isResolvableEx,
		"isInNetEx":           h.isInNetEx,
		"dnsResolveEx":        h.dnsResolveEx,
		"myIpAddressEx":       h.myIPAddress,
		"sortIpAddressList":   sortIPAddressList,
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

func (h *helpers) addresses(host string) []net.IP {
	if ip := net.ParseIP(host); ip != nil {
		return []net.IP{ip}
	}
	if h.lookups >= lookupBudget {
		return nil
	}
	h.lookups++
	ctx, cancel := context.WithTimeout(h.ctx, lookupLimit)
	defer cancel()
	found, err := h.resolver.LookupIP(ctx, host)
	if err != nil {
		return nil
	}
	return found
}

func (h *helpers) address(host string) net.IP {
	if found := h.addresses(host); len(found) > 0 {
		return found[0].To4()
	}
	return nil
}

func (h *helpers) dnsResolveEx(host string) string {
	found := h.addresses(host)
	texts := make([]string, len(found))
	for index, ip := range found {
		texts[index] = ip.String()
	}
	return strings.Join(texts, listSeparator)
}

func (h *helpers) isResolvableEx(host string) bool {
	return len(h.addresses(host)) > 0
}

func (h *helpers) isInNetEx(host, prefix string) bool {
	_, network, err := net.ParseCIDR(prefix)
	if err != nil {
		return false
	}
	return slices.ContainsFunc(h.addresses(host), network.Contains)
}

func sortIPAddressList(list string) string {
	parts := strings.Split(list, listSeparator)
	slices.SortStableFunc(parts, func(first, second string) int {
		return cmp.Or(ipFamilyRank(first)-ipFamilyRank(second), strings.Compare(first, second))
	})
	return strings.Join(parts, listSeparator)
}

func ipFamilyRank(text string) int {
	if ip := net.ParseIP(strings.TrimSpace(text)); ip != nil && ip.To4() == nil {
		return 0
	}
	return 1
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
