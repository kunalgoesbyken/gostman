package engine

import (
	"net/http"
	"net/netip"
	"net/url"
	"strings"
)

const (
	ProxyReasonProxy        = "proxy"
	ProxyReasonOff          = "off"
	ProxyReasonBypass       = "bypass"
	ProxyReasonPACDirect    = "pac-direct"
	ProxyReasonSystemDirect = "system-direct"
	ProxyReasonDatagram     = "udp-direct"

	localHostPattern = "<local>"
)

type proxyVerdict struct {
	via     *url.URL
	reason  string
	matched string
	source  string
}

type proxyPicker func(*http.Request) (proxyVerdict, error)

type proxyPlan struct {
	mode string
	pick proxyPicker
	auth string
	user *url.Userinfo
}

func direct(reason string) proxyVerdict {
	return proxyVerdict{reason: reason}
}

func (n *Network) plan(setting Proxy) (*proxyPlan, error) {
	n.mu.Lock()
	defer n.mu.Unlock()
	if made, ok := n.plans[setting]; ok {
		return made, nil
	}
	made, err := n.build(setting)
	if err != nil {
		return nil, err
	}
	n.plans[setting] = made
	return made, nil
}

func (n *Network) build(setting Proxy) (*proxyPlan, error) {
	if _, known := proxyAuthNames[setting.Auth]; setting.Auth != "" && !known {
		return nil, unsupportedProxyAuth(setting.Auth)
	}
	bypassed := splitHosts(setting.Bypass)
	switch setting.Mode {
	case ProxyNone:
		return &proxyPlan{mode: ProxyNone, pick: func(*http.Request) (proxyVerdict, error) { return direct(ProxyReasonOff), nil }}, nil
	case ProxyCustom:
		return customPlan(setting, bypassed)
	case ProxyPAC:
		script, err := n.pacFor(setting.URL)
		if err != nil {
			return nil, err
		}
		return signedInPlan(setting.Auth, &proxyPlan{mode: ProxyPAC, pick: bypassing(script, bypassed)})
	}
	return signedInPlan(setting.Auth, &proxyPlan{mode: ProxySystem, pick: bypassing(n.systemPicker(), bypassed)})
}

func customPlan(setting Proxy, bypassed []string) (*proxyPlan, error) {
	via, err := parseProxyAddress(setting.URL)
	if err != nil {
		return nil, err
	}
	made := &proxyPlan{mode: ProxyCustom, auth: setting.Auth}
	if setting.Auth != "" {
		if via.Scheme != "http" && via.Scheme != "https" {
			return nil, proxyAuthNeedsHTTP(setting.Auth, via.Scheme)
		}
		if setting.Auth == ProxyAuthNTLM && via.User == nil {
			return nil, ntlmNeedsAddress()
		}
		made.user, via.User = via.User, nil
	}
	made.pick = bypassing(fixed(via), bypassed)
	return made, nil
}

func signedInPlan(auth string, made *proxyPlan) (*proxyPlan, error) {
	if auth == ProxyAuthNTLM {
		return nil, ntlmNeedsAddress()
	}
	made.auth = auth
	return made, nil
}

func fixed(via *url.URL) proxyPicker {
	return func(*http.Request) (proxyVerdict, error) {
		return proxyVerdict{via: via, reason: ProxyReasonProxy}, nil
	}
}

func bypassing(inner proxyPicker, bypassed []string) proxyPicker {
	if len(bypassed) == 0 {
		return inner
	}
	return func(request *http.Request) (proxyVerdict, error) {
		if matched, found := matchingPattern(bypassed, strings.ToLower(request.URL.Hostname())); found {
			return proxyVerdict{reason: ProxyReasonBypass, matched: matched}, nil
		}
		return inner(request)
	}
}

func parseProxyAddress(raw string) (*url.URL, error) {
	address := escapedUserinfo(strings.TrimSpace(raw))
	if !strings.Contains(address, "://") {
		address = "http://" + address
	}
	via, err := url.Parse(address)
	if err != nil || via.Host == "" {
		return nil, invalidProxy(raw)
	}
	via.Scheme = strings.ToLower(via.Scheme)
	if !proxySchemes[via.Scheme] {
		return nil, unsupportedProxyScheme(via.Scheme)
	}
	return via, nil
}

func splitHosts(list string) []string {
	var hosts []string
	for _, entry := range strings.Split(list, ",") {
		if host := strings.ToLower(strings.TrimSpace(entry)); host != "" {
			hosts = append(hosts, host)
		}
	}
	return hosts
}

func matchingPattern(patterns []string, host string) (string, bool) {
	for _, pattern := range patterns {
		if hostMatches(pattern, host) {
			return pattern, true
		}
	}
	return "", false
}

func hostMatches(pattern, host string) bool {
	switch {
	case pattern == localHostPattern:
		return !strings.Contains(host, ".")
	case pattern == ProxyBypassAll:
		return true
	case strings.HasSuffix(pattern, ProxyBypassAll) && !strings.HasPrefix(pattern, ProxyBypassAll):
		return strings.HasPrefix(host, strings.TrimSuffix(pattern, ProxyBypassAll))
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
