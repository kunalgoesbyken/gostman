package engine

import "net/http"

type publicRoute struct {
	guarded http.RoundTripper
	proxied http.RoundTripper
	policy  Policy
}

func (p Policy) PublicTransport() http.RoundTripper {
	guarded := p
	guarded.BlockPrivate, guarded.NoClientCert = true, true
	if p.Network == nil {
		return guarded.Transport(false)
	}
	proxied := p
	proxied.NoClientCert = true
	return publicRoute{guarded: guarded.Transport(false), proxied: proxied.Transport(false), policy: p}
}

func (r publicRoute) RoundTrip(request *http.Request) (*http.Response, error) {
	if !r.policy.UsesProxy(request.URL) {
		return r.guarded.RoundTrip(request)
	}
	if IsInternalHost(request.Context(), request.URL.Hostname()) {
		return nil, errBlockedAddress
	}
	return r.proxied.RoundTrip(request)
}
