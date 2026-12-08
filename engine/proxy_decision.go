package engine

import (
	"strconv"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	requestProxySource = "the proxy setting of this request"
	folderProxySource  = "the proxy setting of the folder "
)

type ProxyDecision struct {
	Level     string           `json:"level"`
	Name      string           `json:"name,omitempty"`
	Mode      string           `json:"mode"`
	Via       string           `json:"via,omitempty"`
	Reason    string           `json:"reason"`
	Matched   string           `json:"matched,omitempty"`
	Withheld  string           `json:"withheld,omitempty"`
	Ignored   *ProxyOrigin     `json:"ignored,omitempty"`
	Negotiate bool             `json:"negotiate,omitempty"`
	Source    string           `json:"source,omitempty"`
	Host      string           `json:"host,omitempty"`
	Text      string           `json:"text"`
	Localized *locales.Message `json:"localized,omitempty"`
}

var proxyWhat = map[string]locales.Code{
	ProxyReasonProxy:        locales.EngineProxyWhatVia,
	ProxyReasonOff:          locales.EngineProxyWhatOff,
	ProxyReasonBypass:       locales.EngineProxyWhatBypass,
	ProxyReasonPACDirect:    locales.EngineProxyWhatPacDirect,
	ProxyReasonSystemDirect: locales.EngineProxyWhatSystemDirect,
	ProxyReasonDatagram:     locales.EngineProxyWhatUdpDirect,
}

var proxySources = map[string]locales.Code{
	ProxySourceGnome:       locales.EngineProxySourceGnome,
	ProxySourceKDE:         locales.EngineProxySourceKde,
	ProxySourceEnvironment: locales.EngineProxySourceEnvironment,
}

var proxyWhere = map[string]locales.Code{
	ProxyLevelRequest:   locales.EngineProxyWhereRequest,
	ProxyLevelFolder:    locales.EngineProxyWhereFolder,
	ProxyLevelWorkspace: locales.EngineProxyWhereWorkspace,
	ProxyLevelApp:       locales.EngineProxyWhereApp,
	ProxyLevelFlag:      locales.EngineProxyWhereFlag,
	ProxyLevelSystem:    locales.EngineProxyWhereSystem,
}

var proxyWhy = map[string]locales.Code{
	ProxyWithheldUntrusted: locales.EngineProxyWhyUntrusted,
	ProxyWithheldHosted:    locales.EngineProxyWhyHosted,
	ProxyWithheldFlag:      locales.EngineProxyWhyFlag,
	ProxyWithheldAllowlist: locales.EngineProxyWhyAllowlist,
}

func decisionFor(origin ProxyOrigin, mode, host string, verdict proxyVerdict, negotiate bool) ProxyDecision {
	decision := ProxyDecision{Level: origin.Level, Name: origin.Name, Mode: mode, Reason: verdict.reason, Matched: verdict.matched, Negotiate: negotiate, Source: verdict.source, Host: host}
	if verdict.via != nil {
		decision.Via = maskedAddress(verdict.via)
	}
	return decision.worded()
}

func (d ProxyDecision) worded() ProxyDecision {
	said := d.summary()
	d.Text, d.Localized = said.String(), &said
	return d
}

func (d ProxyDecision) summary() locales.Message {
	said := locales.New(locales.EngineProxySummary, locales.Params{"what": d.what(), "where": d.where()})
	if d.Ignored == nil {
		return said
	}
	return locales.New(locales.EngineProxyWithheld, locales.Params{"summary": said, "set": d.Ignored.message(), "why": locales.New(proxyWhy[d.Withheld], nil)})
}

func (d ProxyDecision) what() locales.Message {
	code := proxyWhat[d.Reason]
	params := locales.Params{"via": d.Via, "host": d.Host, "matched": d.Matched}
	if source, known := d.sourceMessage(); known && d.Reason == ProxyReasonProxy && d.Level != ProxyLevelSystem {
		code, params["source"] = locales.EngineProxyWhatViaFrom, source
	}
	return locales.New(code, params)
}

func (d ProxyDecision) where() locales.Message {
	if source, known := d.sourceMessage(); known && d.Level == ProxyLevelSystem {
		return locales.New(locales.EngineProxyWhereSystemFrom, locales.Params{"source": source})
	}
	return d.origin().message()
}

func (d ProxyDecision) sourceMessage() (locales.Message, bool) {
	code, known := proxySources[d.Source]
	return locales.New(code, nil), known
}

func (d ProxyDecision) origin() ProxyOrigin {
	return ProxyOrigin{Level: d.Level, Name: d.Name}
}

func (o ProxyOrigin) message() locales.Message {
	return locales.New(proxyWhere[o.Level], locales.Params{"name": o.Name})
}

func (d ProxyDecision) withheldBy(choice ProxyChoice) ProxyDecision {
	d.Withheld, d.Ignored = choice.Withheld, &choice.Origin
	return d.worded()
}

func (r route) errorSource() string {
	return r.network.errorSource(r.proxy)
}

func (n *Network) errorSource(use *ProxyUse) string {
	last := use.Decision()
	if last == nil || last.Withheld != "" {
		return n.proxySource
	}
	switch last.Level {
	case ProxyLevelRequest:
		return requestProxySource
	case ProxyLevelFolder:
		return folderProxySource + strconv.Quote(last.Name)
	}
	return n.proxySource
}
