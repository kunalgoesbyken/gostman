package engine

import (
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine/lru"
	"github.com/kunalgoesbyken/gostman/engine/proxy"
	"golang.org/x/sync/singleflight"
)

const (
	ProxySystem = "system"
	ProxyNone   = "none"
	ProxyCustom = "custom"

	noCertificate = -1

	idleConnections        = 512
	idleConnectionsPerHost = 512
)

var proxySchemes = map[string]bool{"http": true, "https": true, "socks5": true, "socks5h": true}

type ClientCertificate struct {
	Host        string
	Certificate tls.Certificate
}

type NetworkConfig struct {
	ProxyMode    string
	ProxyURL     string
	ProxyBypass  string
	ProxySource  string
	ProxyLevel   string
	ProxyForced  bool
	ProxyAuth    string
	Authorities  []*x509.Certificate
	Certificates []ClientCertificate
	Advice       Advice
	Resolve      []HostResolution
	IPFamily     string
}

type hostCertificate struct {
	host        string
	certificate tls.Certificate
}

type transportKey struct {
	blockPrivate bool
	insecureTLS  bool
	certificate  int
	version      HTTPVersion
	profile      Profile
	tunnel       *proxyPlan
}

type TLSKey struct {
	BlockPrivate bool
	Insecure     bool
	Certificate  int
}

type Network struct {
	base         *proxyPlan
	baseOrigin   ProxyOrigin
	forced       bool
	proxySource  string
	certificates []hostCertificate
	roots        *x509.CertPool
	advice       Advice
	resolutions  []HostResolution
	family       string

	mu         sync.Mutex
	transports *lru.Cache[transportKey, *http.Transport]
	plans      *lru.Cache[Proxy, *proxyPlan]
	pacMu      sync.Mutex
	pacs       *lru.Cache[string, *pacEntry]
	pacFlights singleflight.Group

	shapersMu sync.Mutex
	shapers   *lru.Cache[Profile, *shaper]

	tlsMu      sync.Mutex
	tlsConfigs *lru.Cache[TLSKey, *tls.Config]
}

const environmentProxySource = "the HTTPS_PROXY and HTTP_PROXY environment variables"

var defaultNetwork = mustNetwork(NetworkConfig{})

func mustNetwork(config NetworkConfig) *Network {
	network, err := NewNetwork(config)
	if err != nil {
		panic(err)
	}
	return network
}

func (c NetworkConfig) With(layer NetworkConfig) NetworkConfig {
	if layer.ProxyMode != "" {
		c.ProxyMode, c.ProxyURL, c.ProxyBypass, c.ProxySource = layer.ProxyMode, layer.ProxyURL, layer.ProxyBypass, layer.ProxySource
		c.ProxyLevel, c.ProxyForced, c.ProxyAuth = layer.ProxyLevel, layer.ProxyForced, layer.ProxyAuth
	} else if strings.TrimSpace(layer.ProxyBypass) != "" {
		c.ProxyBypass = strings.Join([]string{c.ProxyBypass, layer.ProxyBypass}, ",")
	}
	c.Authorities = append(slices.Clip(c.Authorities), layer.Authorities...)
	c.Certificates = append(slices.Clip(layer.Certificates), c.Certificates...)
	c.Resolve = append(slices.Clip(c.Resolve), layer.Resolve...)
	if layer.IPFamily != "" {
		c.IPFamily = layer.IPFamily
	}
	return c
}

func NewNetwork(config NetworkConfig) (*Network, error) {
	network := &Network{
		forced:      config.ProxyForced,
		proxySource: proxySourceFor(config),
		baseOrigin:  ProxyOrigin{Level: levelOf(config)},
		roots:       rootsFor(config.Authorities),
		advice:      config.Advice,
		resolutions: config.Resolve,
		transports:  lru.New[transportKey, *http.Transport](transportCacheSize, (*http.Transport).CloseIdleConnections),
		plans:       lru.New[Proxy, *proxyPlan](planCacheSize, nil),
		pacs:        lru.New[string, *pacEntry](pacCacheSize, nil),
		shapers:     lru.New[Profile, *shaper](shaperCacheSize, nil),
		tlsConfigs:  lru.New[TLSKey, *tls.Config](tlsConfigCacheSize, nil),
	}
	base, err := network.plan(config.setting())
	if err != nil {
		return nil, err
	}
	network.base = base
	family, err := NormalizeIPFamily(config.IPFamily)
	if err != nil {
		return nil, err
	}
	network.family = family
	for _, entry := range config.Certificates {
		host := strings.ToLower(strings.TrimSpace(entry.Host))
		if host == "" {
			return nil, fmt.Errorf("a client certificate has no host")
		}
		network.certificates = append(network.certificates, hostCertificate{host, entry.Certificate})
	}
	return network, nil
}

func levelOf(config NetworkConfig) string {
	if config.ProxyLevel == "" {
		return ProxyLevelSystem
	}
	return config.ProxyLevel
}

func (c NetworkConfig) setting() Proxy {
	return Proxy{Mode: c.ProxyMode, URL: c.ProxyURL, Bypass: c.ProxyBypass, Auth: c.ProxyAuth}
}

func proxySourceFor(config NetworkConfig) string {
	if config.ProxySource == "" && (config.ProxyMode == "" || config.ProxyMode == ProxySystem) {
		return environmentProxySource
	}
	return config.ProxySource
}

func rootsFor(authorities []*x509.Certificate) *x509.CertPool {
	if len(authorities) == 0 {
		return nil
	}
	roots, err := x509.SystemCertPool()
	if err != nil {
		roots = x509.NewCertPool()
	}
	for _, authority := range authorities {
		roots.AddCert(authority)
	}
	return roots
}

func (n *Network) certificateFor(host string) int {
	host = strings.ToLower(host)
	for index, entry := range n.certificates {
		if proxy.HostMatches(entry.host, host) {
			return index
		}
	}
	return noCertificate
}

func (k transportKey) tls() TLSKey {
	if k.blockPrivate {
		return TLSKey{BlockPrivate: true, Insecure: k.insecureTLS, Certificate: noCertificate}
	}
	return TLSKey{Insecure: k.insecureTLS, Certificate: k.certificate}
}

func (n *Network) tlsConfig(key TLSKey) *tls.Config {
	n.tlsMu.Lock()
	defer n.tlsMu.Unlock()

	if config, ok := n.tlsConfigs.Get(key); ok {
		return config.Clone()
	}
	config := &tls.Config{InsecureSkipVerify: key.Insecure, RootCAs: n.roots, ClientSessionCache: tls.NewLRUClientSessionCache(tlsSessionCacheSize)}
	if key.Certificate != noCertificate {
		config.Certificates = []tls.Certificate{n.certificates[key.Certificate].certificate}
	}
	n.tlsConfigs.Put(key, config)
	return config.Clone()
}

func (n *Network) transport(key transportKey) *http.Transport {
	n.mu.Lock()
	defer n.mu.Unlock()

	if transport, ok := n.transports.Get(key); ok {
		return transport
	}
	transport := &http.Transport{
		Proxy:                 n.requestProxy,
		DialContext:           n.shapedFor(n.dialFunc(key.blockPrivate), key.profile),
		MaxIdleConns:          idleConnections,
		MaxIdleConnsPerHost:   idleConnectionsPerHost,
		IdleConnTimeout:       90 * time.Second,
		TLSHandshakeTimeout:   15 * time.Second,
		ExpectContinueTimeout: time.Second,
		TLSClientConfig:       n.tlsConfig(key.tls()),
	}
	protocolsFor(key.version, transport)
	if key.tunnel != nil {
		transport.Proxy, transport.DialContext = nil, n.shapedFor(n.tunnelDial, key.profile)
	}
	if key.blockPrivate {
		transport.Proxy = nil
	}
	n.transports.Put(key, transport)
	return transport
}

type route struct {
	network        *Network
	blockPrivate   bool
	insecureTLS    bool
	insecureServer string
	httpVersion    HTTPVersion
	refusal        func(host string) error
	certificate    func(host string) int
	profile        Profile
	simulation     *simulation
	chance         *Chance
	proxy          *ProxyUse
}

func (r route) skipsVerification(address *url.URL) bool {
	if r.insecureServer == "" || !r.insecureTLS {
		return r.insecureTLS
	}
	_, authority, _ := strings.Cut(r.insecureServer, "://")
	return address.Scheme == "https" && strings.EqualFold(targetAddress(&url.URL{Scheme: address.Scheme, Host: authority}), targetAddress(address))
}

func (r route) RoundTrip(request *http.Request) (*http.Response, error) {
	if err := r.refusal(request.URL.Hostname()); err != nil {
		return nil, err
	}
	reset, err := r.fate()
	if err != nil {
		return nil, err
	}
	key := transportKey{r.blockPrivate, r.skipsVerification(request.URL), r.certificate(request.URL.Hostname()), r.httpVersion, r.profile, nil}
	if key.insecureTLS && r.insecureServer != "" && !r.blockPrivate {
		key.tunnel, _ = r.network.chosen(r.proxy)
	}
	request = r.attached(request)
	response, err := r.network.dispatch(key, r.proxy, request.WithContext(r.proxy.attach(request.Context())))
	if err == nil && reset != nil {
		response.Body.Close()
		return nil, reset
	}
	if err == nil {
		return response, nil
	}
	err = &advisedError{advice: r.network.advice, hasCertificate: key.certificate != noCertificate, err: err}
	if source := r.errorSource(); source != "" {
		return nil, &proxySourceError{source, err}
	}
	return nil, err
}

type proxySourceError struct {
	source string
	err    error
}

func (e *proxySourceError) Error() string {
	return e.err.Error()
}

func (e *proxySourceError) Unwrap() error {
	return e.err
}

func (p Policy) network() *Network {
	if p.Network == nil {
		return defaultNetwork
	}
	return p.Network
}

func (p Policy) route(options Options) route {
	return route{network: p.network(), blockPrivate: p.BlockPrivate, certificate: p.certificateFor, insecureTLS: options.InsecureTLS, insecureServer: options.InsecureServer, httpVersion: options.HTTPVersion, refusal: p.refusal}
}

func (p Policy) Transport(insecureTLS bool) http.RoundTripper {
	return p.route(Options{InsecureTLS: insecureTLS})
}

func (p Policy) TLSKey(host string, insecureTLS bool) TLSKey {
	return transportKey{blockPrivate: p.BlockPrivate, insecureTLS: insecureTLS, certificate: p.certificateFor(host)}.tls()
}

func (p Policy) TLSConfig(host string, insecureTLS bool) *tls.Config {
	return p.network().tlsConfig(p.TLSKey(host, insecureTLS))
}

func protocolsFor(version HTTPVersion, transport *http.Transport) {
	var protocols http.Protocols
	switch version {
	case HTTPVersion1:
		protocols.SetHTTP1(true)
	case HTTPVersion2:
		protocols.SetHTTP2(true)
		protocols.SetUnencryptedHTTP2(true)
	default:
		protocols.SetHTTP1(true)
		protocols.SetHTTP2(true)
	}
	transport.Protocols = &protocols
}

func (p Policy) certificateFor(host string) int {
	if p.NoClientCert {
		return noCertificate
	}
	return p.network().certificateFor(host)
}
