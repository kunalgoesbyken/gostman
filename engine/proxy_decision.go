package engine

import (
	"net/url"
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
	Auth      string           `json:"auth,omitempty"`
	Host      string           `json:"host,omitempty"`
	Text      string           `json:"text"`
	Localized *locales.Message `json:"localized,omitempty"`

	refusal *locales.Message
}

var proxyWhat = map[string]locales.Code{
	ProxyReasonProxy:        locales.EngineProxyWhatVia,
	ProxyReasonOff:          locales.EngineProxyWhatOff,
	ProxyReasonBypass:       locales.EngineProxyWhatBypass,
	ProxyReasonPACDirect:    locales.EngineProxyWhatPacDirect,
	ProxyReasonSystemDirect: locales.EngineProxyWhatSystemDirect,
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

func decisionFor(origin ProxyOrigin, mode, host string, verdict proxyVerdict, auth string) ProxyDecision {
	decision := ProxyDecision{Level: origin.Level, Name: origin.Name, Mode: mode, Reason: verdict.reason, Matched: verdict.matched, Host: host}
	if verdict.via != nil {
		decision.Via = maskedAddress(verdict.via)
		if proxySignsIn(verdict.via) {
			decision.Auth = auth
		}
	}
	return decision.worded()
}

func proxySignsIn(via *url.URL) bool {
	return via.Scheme == "http" || via.Scheme == "https"
}

func (d ProxyDecision) refusedWith(message locales.Message) ProxyDecision {
	d.refusal = &message
	return d.worded()
}

func (d ProxyDecision) worded() ProxyDecision {
	said := d.summary()
	d.Text, d.Localized = said.String(), &said
	return d
}

func (d ProxyDecision) summary() locales.Message {
	what := locales.New(proxyWhat[d.Reason], locales.Params{"via": d.Via, "host": d.Host, "matched": d.Matched, "auth": proxyAuthNames[d.Auth]})
	if d.Auth != "" && d.Reason == ProxyReasonProxy {
		what = locales.New(locales.EngineProxyWhatViaAuth, what.Params)
	}
	said := locales.New(locales.EngineProxySummary, locales.Params{"what": what, "where": d.origin().message()})
	if d.refusal != nil {
		said = locales.New(locales.EngineProxyRefused, locales.Params{"summary": said, "refusal": *d.refusal})
	}
	if d.Ignored == nil {
		return said
	}
	return locales.New(locales.EngineProxyWithheld, locales.Params{"summary": said, "set": d.Ignored.message(), "why": locales.New(proxyWhy[d.Withheld], nil)})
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
	last := r.proxy.Decision()
	if last == nil || last.Withheld != "" {
		return r.network.proxySource
	}
	switch last.Level {
	case ProxyLevelRequest:
		return requestProxySource
	case ProxyLevelFolder:
		return folderProxySource + strconv.Quote(last.Name)
	}
	return r.network.proxySource
}
