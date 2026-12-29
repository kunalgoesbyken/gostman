package engine

import (
	"errors"
	"fmt"
	"net"
	"net/netip"
	"slices"
	"strings"

	"golang.org/x/net/idna"
)

const (
	AnyHost        = "*"
	wildcardPrefix = "*."
	longestLabel   = 63
)

var longestHost = limits.LongestHost

var (
	errNotHostRule = errors.New("write a host name, an IP address, a CIDR range such as 10.0.0.0/24 or a pattern such as *.internal.example, without scheme, port or path")
	errMappedRange = errors.New("write a range of IPv4 addresses in its IPv4 form")
	errNumberHost  = errors.New("write an IP address the usual way, such as 127.0.0.1, not as a number or in hexadecimal or octal")
	hexPrefix      = "0x"
)

type HostRules struct {
	any      bool
	exact    map[string]bool
	suffixes []string
	networks []netip.Prefix
}

func CanonicalHost(host string) string {
	name := strings.TrimSpace(host)
	if strings.HasPrefix(name, "[") && strings.HasSuffix(name, "]") {
		name = name[1 : len(name)-1]
	}
	name = strings.TrimSuffix(name, ".")
	if address, err := netip.ParseAddr(name); err == nil {
		return address.Unmap().String()
	}
	if ascii, err := idna.Lookup.ToASCII(name); err == nil {
		return ascii
	}
	return asciiLower(name)
}

func asciiLower(text string) string {
	return strings.Map(func(character rune) rune {
		if character >= 'A' && character <= 'Z' {
			return character + 'a' - 'A'
		}
		return character
	}, text)
}

func isHostName(name string) bool {
	if name == "" || len(name) > longestHost {
		return false
	}
	for _, label := range strings.Split(name, ".") {
		if label == "" || len(label) > longestLabel || strings.ContainsFunc(label, notLabelCharacter) {
			return false
		}
	}
	return true
}

func notLabelCharacter(character rune) bool {
	return (character < 'a' || character > 'z') && (character < '0' || character > '9') && character != '-' && character != '_'
}

func ExactHost(entry string) (string, error) {
	host := CanonicalHost(entry)
	if address, err := netip.ParseAddr(host); err == nil && address.Zone() == "" {
		return host, nil
	}
	if !isHostName(host) {
		return "", errNotHostRule
	}
	if isNumberHost(host) {
		return "", errNumberHost
	}
	return host, nil
}

func ExactHosts(hosts []string) HostRules {
	rules := HostRules{exact: map[string]bool{}}
	for _, host := range hosts {
		rules.exact[CanonicalHost(host)] = true
	}
	return rules
}

func parseNetwork(text string) (netip.Prefix, error) {
	prefix, err := netip.ParsePrefix(text)
	if err != nil {
		return netip.Prefix{}, errNotHostRule
	}
	if prefix.Addr().Is4In6() {
		if prefix.Bits() < 96 {
			return netip.Prefix{}, errMappedRange
		}
		prefix = netip.PrefixFrom(prefix.Addr().Unmap(), prefix.Bits()-96)
	}
	return prefix.Masked(), nil
}

func parseWildcard(domain string) (string, error) {
	host := CanonicalHost(domain)
	if _, err := netip.ParseAddr(host); err == nil || !isHostName(host) {
		return "", errNotHostRule
	}
	if isNumberHost(host) {
		return "", errNumberHost
	}
	return "." + host, nil
}

func isNumberHost(name string) bool {
	return !slices.ContainsFunc(strings.Split(name, "."), func(label string) bool { return !isNumberLabel(label) })
}

func isNumberLabel(label string) bool {
	digits, isHex := strings.CutPrefix(label, hexPrefix)
	if !isHex && digits == "" {
		return false
	}
	return !strings.ContainsFunc(digits, func(character rune) bool {
		return (character < '0' || character > '9') && (!isHex || character < 'a' || character > 'f')
	})
}

func (r *HostRules) add(entry string) error {
	text := strings.TrimSpace(entry)
	switch {
	case text == AnyHost:
		r.any = true
	case strings.HasPrefix(text, wildcardPrefix):
		suffix, err := parseWildcard(text[len(wildcardPrefix):])
		if err != nil {
			return err
		}
		r.suffixes = append(r.suffixes, suffix)
	case strings.Contains(text, "/"):
		network, err := parseNetwork(text)
		if err != nil {
			return err
		}
		r.networks = append(r.networks, network)
	default:
		host, err := ExactHost(text)
		if err != nil {
			return err
		}
		r.exact[host] = true
	}
	return nil
}

func ParseHostRules(entries []string) (HostRules, error) {
	rules := HostRules{exact: map[string]bool{}}
	for _, entry := range entries {
		if err := rules.add(entry); err != nil {
			return HostRules{}, fmt.Errorf("%q: %w", entry, err)
		}
	}
	return rules, nil
}

func (r HostRules) Permits(host string) bool {
	if r.any {
		return true
	}
	name := CanonicalHost(withoutPort(host))
	if r.exact[name] {
		return true
	}
	if address, err := netip.ParseAddr(name); err == nil {
		return slices.ContainsFunc(r.networks, func(network netip.Prefix) bool { return network.Contains(address) })
	}
	return isHostName(name) && slices.ContainsFunc(r.suffixes, func(suffix string) bool { return strings.HasSuffix(name, suffix) })
}

func withoutPort(host string) string {
	if stripped, _, err := net.SplitHostPort(host); err == nil {
		return stripped
	}
	return host
}

func endsInNumber(name string) bool {
	return isNumberLabel(name[strings.LastIndex(name, ".")+1:])
}
