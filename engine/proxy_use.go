package engine

import (
	"context"
	"net/http"
	"net/url"
	"sync"

	"github.com/kunalgoesbyken/gostman/locales"
)

type ProxyUse struct {
	choice   ProxyChoice
	provider KerberosProvider
	refusal  error

	mu   sync.Mutex
	last *ProxyDecision
}

type proxyUseKey struct{}

func (p Policy) NewProxyUse(options Options, layers []Layer, expansion *Expansion) (*ProxyUse, error) {
	choice, err := p.resolveProxy(options, layers, expansion)
	if err != nil {
		return nil, err
	}
	return &ProxyUse{choice: choice, provider: p.Kerberos, refusal: p.kerberosRefusal()}, nil
}

func (u *ProxyUse) Decision() *ProxyDecision {
	if u == nil {
		return nil
	}
	u.mu.Lock()
	defer u.mu.Unlock()
	return u.last
}

func (u *ProxyUse) Choice() ProxyChoice {
	if u == nil {
		return ProxyChoice{}
	}
	return u.choice
}

func (u *ProxyUse) note(decision ProxyDecision) {
	u.mu.Lock()
	defer u.mu.Unlock()
	u.last = &decision
}

func (u *ProxyUse) refuse(message locales.Message) {
	if u == nil {
		return
	}
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.last == nil {
		return
	}
	refused := u.last.refusedWith(message)
	u.last = &refused
}

func (u *ProxyUse) kerberos() KerberosProvider {
	if u == nil {
		return nil
	}
	return u.provider
}

func (u *ProxyUse) kerberosRefusal() error {
	if u == nil {
		return errKerberosUnavailable
	}
	return u.refusal
}

func (u *ProxyUse) setting() Proxy {
	if u == nil {
		return Proxy{}
	}
	return u.choice.Setting
}

func (u *ProxyUse) attach(ctx context.Context) context.Context {
	return context.WithValue(ctx, proxyUseKey{}, u)
}

func proxyUseOf(ctx context.Context) *ProxyUse {
	use, _ := ctx.Value(proxyUseKey{}).(*ProxyUse)
	return use
}

func (n *Network) chosen(use *ProxyUse) (*proxyPlan, ProxyOrigin) {
	if setting := use.setting(); setting.Set() {
		if plan, err := n.plan(setting); err == nil {
			return plan, use.choice.Origin
		}
	}
	return n.base, n.baseOrigin
}

func (n *Network) verdictFor(use *ProxyUse, request *http.Request) (proxyVerdict, error) {
	plan, origin := n.chosen(use)
	verdict, err := plan.pick(request)
	if err != nil || use == nil {
		return verdict, err
	}
	decision := decisionFor(origin, plan.mode, request.URL.Hostname(), verdict, plan.auth)
	if use.choice.Withheld != "" {
		decision = decision.withheldBy(use.choice)
	}
	use.note(decision)
	return verdict, nil
}

func (n *Network) requestProxy(request *http.Request) (*url.URL, error) {
	verdict, err := n.verdictFor(proxyUseOf(request.Context()), request)
	return verdict.via, err
}
