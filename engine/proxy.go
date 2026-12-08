package engine

import (
	"net/url"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	ProxyPAC       = "pac"
	ProxyBypassAll = "*"

	ProxyLevelRequest   = "request"
	ProxyLevelFolder    = "folder"
	ProxyLevelWorkspace = "workspace"
	ProxyLevelApp       = "app"
	ProxyLevelFlag      = "flag"
	ProxyLevelSystem    = "system"

	ProxyWithheldUntrusted = "untrusted"
	ProxyWithheldHosted    = "hosted"
	ProxyWithheldFlag      = "flag"
	ProxyWithheldAllowlist = "allowlist"

	pacPrefix = "pac:"
)

type Proxy struct {
	Mode      string `json:"mode,omitempty"`
	URL       string `json:"url,omitempty"`
	Bypass    string `json:"bypass,omitempty"`
	Negotiate bool   `json:"negotiate,omitempty"`
}

func (p Proxy) Set() bool {
	return p.Mode != ""
}

func ParseProxy(text, bypass string) Proxy {
	trimmed := strings.TrimSpace(text)
	switch {
	case trimmed == "":
		return Proxy{}
	case trimmed == ProxyNone || trimmed == ProxySystem:
		return Proxy{Mode: trimmed, Bypass: bypass}
	case strings.HasPrefix(strings.ToLower(trimmed), pacPrefix):
		return Proxy{Mode: ProxyPAC, URL: strings.TrimSpace(trimmed[len(pacPrefix):]), Bypass: bypass}
	}
	return Proxy{Mode: ProxyCustom, URL: trimmed, Bypass: bypass}
}

func (p Proxy) Masked() Proxy {
	p.URL = maskedText(p.URL)
	return p
}

func (p Proxy) Text() string {
	switch p.Mode {
	case ProxyPAC:
		return pacPrefix + p.URL
	case ProxyCustom:
		return p.URL
	}
	return p.Mode
}

type ProxyOrigin struct {
	Level string `json:"level"`
	Name  string `json:"name,omitempty"`
}

type ProxyChoice struct {
	Setting  Proxy
	Origin   ProxyOrigin
	Withheld string
}

func InheritedProxy(own Proxy, layers []Layer) (Proxy, ProxyOrigin) {
	if own.Set() {
		return own, ProxyOrigin{Level: ProxyLevelRequest}
	}
	for i := len(layers) - 1; i >= 0; i-- {
		if layers[i].Proxy.Set() {
			return layers[i].Proxy, ProxyOrigin{Level: ProxyLevelFolder, Name: layers[i].Name}
		}
	}
	return Proxy{}, ProxyOrigin{}
}

func (o Options) withProxyFrom(layers []Layer) Options {
	o.Proxy, _ = InheritedProxy(o.Proxy, layers)
	return o
}

type SocketRoute struct {
	Options   Options `json:"options"`
	Inherited []Layer `json:"inherited"`
	Variables string  `json:"variables"`
}

func (p Policy) ProxyUseFor(options Options, layers []Layer, variables string) (*ProxyUse, error) {
	expansion, err := NewExpansion(variables)
	if err != nil {
		return nil, err
	}
	return p.NewProxyUse(options, layers, expansion)
}

func (p Policy) resolveProxy(options Options, layers []Layer, expansion *Expansion) (ProxyChoice, error) {
	setting, origin := InheritedProxy(options.Proxy, layers)
	if !setting.Set() {
		return ProxyChoice{}, nil
	}
	if withheld := p.proxyWithheld(); withheld != "" {
		return ProxyChoice{Origin: origin, Withheld: withheld}, nil
	}
	expanded, err := expandedProxy(setting, expansion)
	if err != nil {
		return ProxyChoice{}, err
	}
	if _, err := p.network().plan(expanded); err != nil {
		return ProxyChoice{}, err
	}
	return ProxyChoice{Setting: expanded, Origin: origin}, nil
}

func (p Policy) proxyWithheld() string {
	switch {
	case p.network().forced:
		return ProxyWithheldFlag
	case p.Permit != nil:
		return ProxyWithheldAllowlist
	case !p.ProxyOverrides && p.ProxyWithheld != "":
		return p.ProxyWithheld
	case !p.ProxyOverrides:
		return ProxyWithheldHosted
	}
	return ""
}

func expandedProxy(setting Proxy, expansion *Expansion) (Proxy, error) {
	before := len(expansion.Missing())
	setting.URL, setting.Bypass = expansion.Text(setting.URL), expansion.Text(setting.Bypass)
	if missing := expansion.Missing()[before:]; len(missing) > 0 {
		return Proxy{}, locales.Errorf(locales.EngineProxyUnresolved, locales.Params{"names": locales.Unit(missing)})
	}
	return setting, nil
}

func invalidProxy(address string) error {
	return locales.Errorf(locales.EngineProxyInvalidAddress, locales.Params{"address": address})
}

func unsupportedProxyScheme(scheme string) error {
	return locales.Errorf(locales.EngineProxyUnsupportedScheme, locales.Params{"scheme": scheme})
}

func maskedAddress(address *url.URL) string {
	return address.Redacted()
}

type PreparedProxy struct {
	Mode    string `json:"mode"`
	Address string `json:"address,omitempty"`
	Bypass  string `json:"bypass,omitempty"`
}

func preparedProxy(own Proxy, layers []Layer, substitute func(string) string) *PreparedProxy {
	setting, _ := InheritedProxy(own, layers)
	if setting.Mode != ProxyCustom && setting.Mode != ProxyNone {
		return nil
	}
	return &PreparedProxy{Mode: setting.Mode, Address: maskedText(substitute(setting.URL)), Bypass: substitute(setting.Bypass)}
}

func maskedText(address string) string {
	if before, _, after, found := ProxyPassword(address); found {
		return before + "xxxxx" + after
	}
	return address
}

func ProxyPassword(address string) (before, password, after string, found bool) {
	start := 0
	if index := strings.Index(address, "://"); index >= 0 {
		start = index + len("://")
	}
	end := len(address)
	if index := strings.IndexByte(address[start:], '/'); index >= 0 {
		end = start + index
	}
	at := strings.LastIndex(address[start:end], "@")
	if at < 0 {
		return address, "", "", false
	}
	at += start
	colon := strings.IndexByte(address[start:at], ':')
	if colon < 0 {
		return address, "", "", false
	}
	colon += start
	return address[:colon+1], address[colon+1 : at], address[at:], true
}
