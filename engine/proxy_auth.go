package engine

import (
	"context"
	"encoding/base64"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	headerProxyAuthenticate = "Proxy-Authenticate"
	proxyAuthLegs           = 4
	pinnedIdle              = 2 * time.Second
)

type proxyAuthSession interface {
	Start() (string, error)
	Reply(challenges []string) (string, error)
	Close()
}

type basicSession struct {
	value string
}

func newBasicSession(user *url.Userinfo) proxyAuthSession {
	password, _ := user.Password()
	credentials := base64.StdEncoding.EncodeToString([]byte(user.Username() + ":" + password))
	return basicSession{proxyNameBasic + " " + credentials}
}

func (s basicSession) Start() (string, error) { return s.value, nil }

func (basicSession) Reply([]string) (string, error) { return "", nil }

func (basicSession) Close() {}

func (n *Network) proxyAuth(ctx context.Context, use *ProxyUse, plan *proxyPlan, via *url.URL) (proxyAuthSession, error) {
	switch {
	case plan.auth == ProxyAuthNegotiate:
		return newNegotiateSession(ctx, use, plan.user, via)
	case plan.auth == ProxyAuthNTLM:
		return newNTLMSession(plan.user), nil
	case via.User != nil:
		return newBasicSession(via.User), nil
	}
	return nil, nil
}

func signInName(plan *proxyPlan, via *url.URL) string {
	switch {
	case plan.auth != "":
		return proxyAuthNames[plan.auth]
	case via.User != nil:
		return proxyNameBasic
	}
	return ""
}

func offeredSchemes(values []string) []string {
	var offered []string
	for _, value := range values {
		for _, element := range splitUnquoted(value, ',') {
			scheme, _, _ := strings.Cut(strings.TrimSpace(element), " ")
			if scheme != "" && !strings.Contains(scheme, "=") && !slices.ContainsFunc(offered, func(known string) bool { return strings.EqualFold(known, scheme) }) {
				offered = append(offered, scheme)
			}
		}
	}
	return offered
}

func signInMessage(via *url.URL, chosen string, offered []string) locales.Message {
	params := locales.Params{"via": maskedAddress(via), "chosen": chosen, "offered": locales.Unit(offered)}
	switch {
	case chosen != "" && len(offered) > 0 && !slices.ContainsFunc(offered, func(name string) bool { return strings.EqualFold(name, chosen) }):
		return locales.New(locales.EngineProxySignInOther, params)
	case chosen == proxyNameNegotiate:
		return locales.New(locales.EngineProxySignInNegotiate, params)
	case chosen == proxyNameNTLM:
		return locales.New(locales.EngineProxySignInNtlm, params)
	case chosen == proxyNameBasic:
		return locales.New(locales.EngineProxySignInBasic, params)
	}
	return locales.New(locales.EngineProxySignInNone, params)
}

func (n *Network) connectVia(ctx context.Context, conn net.Conn, via *url.URL, address string) (net.Conn, error) {
	use := proxyUseOf(ctx)
	plan, _ := n.chosen(use)
	session, err := n.proxyAuth(ctx, use, plan, via)
	if err != nil {
		return nil, err
	}
	if session != nil {
		defer session.Close()
	}
	tunneled, err := connect(ctx, conn, via, address, session)
	var refused *tunnelRefusal
	if errors.As(err, &refused) && refused.code == http.StatusProxyAuthRequired {
		message := signInMessage(via, signInName(plan, via), refused.offered)
		use.refuse(message)
		return nil, locales.Caused(message.Code, message.Params, err)
	}
	return tunneled, err
}

func (n *Network) dispatch(key transportKey, use *ProxyUse, request *http.Request) (*http.Response, error) {
	plan, _ := n.chosen(use)
	switch {
	case key.blockPrivate:
		return n.transport(key).RoundTrip(request)
	case plan.auth == "":
		response, err := n.transport(key).RoundTrip(request)
		if err == nil && response.StatusCode == http.StatusProxyAuthRequired {
			n.noteRefusal(use, plan, request, response)
		}
		return response, err
	}
	return n.signedIn(key, use, plan, request)
}

func (n *Network) signedIn(key transportKey, use *ProxyUse, plan *proxyPlan, request *http.Request) (*http.Response, error) {
	verdict, err := n.verdictFor(use, request)
	if err != nil {
		return nil, err
	}
	if request.URL.Scheme == "https" {
		key.tunnel = plan
		return n.transport(key).RoundTrip(request)
	}
	if verdict.via == nil || !proxySignsIn(verdict.via) {
		return n.transport(key).RoundTrip(request)
	}
	session, err := n.proxyAuth(request.Context(), use, plan, verdict.via)
	if err != nil {
		return nil, err
	}
	defer session.Close()
	pinned := n.transport(key).Clone()
	pinned.MaxConnsPerHost, pinned.IdleConnTimeout = 1, pinnedIdle
	pinned.Proxy = func(*http.Request) (*url.URL, error) { return verdict.via, nil }
	return signInLegs(pinned, session, use, signInName(plan, verdict.via), verdict.via, request)
}

func (n *Network) noteRefusal(use *ProxyUse, plan *proxyPlan, request *http.Request, response *http.Response) {
	verdict, err := plan.pick(request)
	if err != nil || verdict.via == nil || !proxySignsIn(verdict.via) {
		return
	}
	use.refuse(signInMessage(verdict.via, signInName(plan, verdict.via), offeredSchemes(response.Header.Values(headerProxyAuthenticate))))
}

func (n *Network) tunnelDial(ctx context.Context, _, address string) (net.Conn, error) {
	via, err := n.proxyAddress(ctx, proxyUseOf(ctx), "https", address)
	if err != nil {
		return nil, err
	}
	if via == nil {
		return n.dialFunc(false)(ctx, "tcp", address)
	}
	return n.tunnel(ctx, via, address)
}

func signInLegs(pinned *http.Transport, session proxyAuthSession, use *ProxyUse, chosen string, via *url.URL, request *http.Request) (*http.Response, error) {
	value, err := session.Start()
	if err != nil {
		return nil, err
	}
	for leg := 1; ; leg++ {
		attempt, err := legRequest(request, leg)
		if err != nil {
			pinned.CloseIdleConnections()
			return nil, err
		}
		attempt.Header.Set(headerProxyAuthorization, value)
		response, err := pinned.RoundTrip(attempt)
		if err != nil || response.StatusCode != http.StatusProxyAuthRequired {
			return pinnedResponse(pinned, response, err)
		}
		challenges := response.Header.Values(headerProxyAuthenticate)
		next := ""
		if leg <= proxyAuthLegs && !response.Close {
			if next, err = session.Reply(challenges); err != nil {
				response.Body.Close()
				pinned.CloseIdleConnections()
				return nil, err
			}
		}
		if next == "" {
			use.refuse(signInMessage(via, chosen, offeredSchemes(challenges)))
			return pinnedResponse(pinned, response, nil)
		}
		io.Copy(io.Discard, io.LimitReader(response.Body, challengeDrain))
		response.Body.Close()
		value = next
	}
}

func legRequest(request *http.Request, leg int) (*http.Request, error) {
	if leg == 1 {
		return request.Clone(request.Context()), nil
	}
	attempt, _, err := replay(request, false)
	if err != nil {
		return nil, err
	}
	if request.Body != nil && request.Body != http.NoBody && request.GetBody == nil {
		return nil, locales.Errorf(locales.EngineProxyUnreplayable, nil)
	}
	return attempt, nil
}

type pinnedBody struct {
	io.ReadCloser
	transport *http.Transport
}

func (b pinnedBody) Close() error {
	err := b.ReadCloser.Close()
	b.transport.CloseIdleConnections()
	return err
}

func pinnedResponse(pinned *http.Transport, response *http.Response, err error) (*http.Response, error) {
	if err != nil {
		pinned.CloseIdleConnections()
		return nil, err
	}
	response.Body = pinnedBody{response.Body, pinned}
	return response, nil
}
