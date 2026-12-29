package engine

import (
	"context"
	"encoding/base64"
	"net/url"

	"github.com/kunalgoesbyken/gostman/locales"
)

type negotiateSession struct {
	session KerberosSession
}

func newNegotiateSession(ctx context.Context, use *ProxyUse, user *url.Userinfo, via *url.URL) (proxyAuthSession, error) {
	provider := use.kerberos()
	if provider == nil {
		return nil, use.kerberosRefusal()
	}
	spn, err := negotiateSPN("", via)
	if err != nil {
		return nil, err
	}
	session, err := openKerberos(ctx, provider, proxyKerberosSpec(spn, user))
	if err != nil {
		return nil, negotiateCause(err)
	}
	return negotiateSession{session}, nil
}

func (s negotiateSession) Start() (string, error) {
	token, err := s.session.Step(nil)
	if err != nil {
		return "", negotiateCause(err)
	}
	if len(token) == 0 {
		return "", negotiateError(locales.EngineKerberosNoToken, nil)
	}
	return negotiateValue(token), nil
}

func (s negotiateSession) Reply(challenges []string) (string, error) {
	token, err := negotiateReply(challenges)
	if err != nil || len(token) == 0 {
		return "", err
	}
	output, err := s.session.Step(token)
	if err != nil {
		return "", negotiateCause(err)
	}
	if len(output) == 0 {
		return "", nil
	}
	return negotiateValue(output), nil
}

func (s negotiateSession) Close() {
	s.session.Close()
}

func negotiateValue(token []byte) string {
	return proxyNameNegotiate + " " + base64.StdEncoding.EncodeToString(token)
}

func proxyKerberosSpec(spn string, user *url.Userinfo) KerberosSpec {
	spec := KerberosSpec{SPN: spn}
	if user != nil {
		spec.Username = user.Username()
		spec.Password, _ = user.Password()
	}
	return spec
}
