package engine

import (
	"encoding/base64"
	"net/http"
	"net/url"

	"github.com/kunalgoesbyken/gostman/locales"
)

func negotiateHeader(provider KerberosProvider, user *url.Userinfo, via *url.URL) (http.Header, error) {
	if provider == nil {
		return nil, locales.Caused(locales.EngineKerberosUnavailable, nil, errKerberosUnavailable)
	}
	spn, err := negotiateSPN("", via)
	if err != nil {
		return nil, err
	}
	session, err := provider(proxyKerberosSpec(spn, user))
	if err != nil {
		return nil, negotiateCause(err)
	}
	defer session.Close()
	token, err := session.Step(nil)
	if err != nil {
		return nil, negotiateCause(err)
	}
	if len(token) == 0 {
		return nil, negotiateError(locales.EngineKerberosNoToken, nil)
	}
	return http.Header{headerProxyAuthorization: {"Negotiate " + base64.StdEncoding.EncodeToString(token)}}, nil
}

func proxyKerberosSpec(spn string, user *url.Userinfo) KerberosSpec {
	spec := KerberosSpec{SPN: spn}
	if user != nil {
		spec.Username = user.Username()
		spec.Password, _ = user.Password()
	}
	return spec
}
