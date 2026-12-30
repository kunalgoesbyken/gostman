package engine

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine/proxy"
)

const (
	ProxyReasonProxy        = "proxy"
	ProxyReasonOff          = "off"
	ProxyReasonBypass       = "bypass"
	ProxyReasonPACDirect    = "pac-direct"
	ProxyReasonSystemDirect = "system-direct"
	ProxyReasonDatagram     = "udp-direct"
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

func (p Policy) UsesProxy(target *url.URL) bool {
	verdict, err := p.network().base.pick(&http.Request{Method: http.MethodGet, URL: target})
	return err == nil && verdict.via != nil
}

func (n *Network) plan(setting Proxy) (*proxyPlan, error) {
	n.mu.Lock()
	defer n.mu.Unlock()
	if made, ok := n.plans.Get(setting); ok {
		return made, nil
	}
	made, err := n.build(setting)
	if err != nil {
		return nil, err
	}
	n.plans.Put(setting, made)
	return made, nil
}

func (n *Network) build(setting Proxy) (*proxyPlan, error) {
	if _, known := proxyAuthNames[setting.Auth]; setting.Auth != "" && !known {
		return nil, unsupportedProxyAuth(setting.Auth)
	}
	bypassed := proxy.SplitHosts(setting.Bypass)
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
		if matched, found := proxy.MatchingPattern(bypassed, strings.ToLower(request.URL.Hostname())); found {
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
