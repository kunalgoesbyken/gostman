package kerberos

import (
	"strings"

	"github.com/alexbrainman/sspi"
	"github.com/alexbrainman/sspi/negotiate"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const contextFlags = sspi.ISC_REQ_MUTUAL_AUTH | sspi.ISC_REQ_CONNECTION

type windowsSession struct {
	spn         string
	explicit    bool
	credentials *sspi.Credentials
	context     *negotiate.ClientContext
}

func start(spec engine.KerberosSpec) (engine.KerberosSession, error) {
	if len(spec.Keytab) > 0 {
		return nil, locales.Errorf(locales.EngineKerberosKeytabWindows, nil)
	}
	credentials, err := acquire(spec)
	if err != nil {
		return nil, locales.Wrap(locales.EngineKerberosCredentials, nil, err)
	}
	return &windowsSession{spn: spec.SPN, explicit: strings.TrimSpace(spec.Username) != "", credentials: credentials}, nil
}

func acquire(spec engine.KerberosSpec) (*sspi.Credentials, error) {
	if strings.TrimSpace(spec.Username) == "" {
		return negotiate.AcquireCurrentUserCredentials()
	}
	user, domain := splitUser(spec.Username, spec.Realm)
	if strings.Contains(spec.Username, realmSeparator) {
		return negotiate.AcquireUserCredentials("", strings.TrimSpace(spec.Username), spec.Password)
	}
	return negotiate.AcquireUserCredentials(domain, user, spec.Password)
}

func (s *windowsSession) Step(token []byte) ([]byte, error) {
	if s.context == nil {
		context, output, err := negotiate.NewClientContextWithFlags(s.credentials, s.spn, contextFlags)
		if err != nil {
			return nil, locales.Wrap(locales.EngineKerberosContext, locales.Params{"spn": s.spn}, err)
		}
		s.context = context
		return s.screened(output)
	}
	_, output, err := s.context.Update(token)
	if err != nil {
		return nil, err
	}
	return s.screened(output)
}

func (s *windowsSession) screened(output []byte) ([]byte, error) {
	if !s.explicit && usesNTLM(output) {
		return nil, locales.Errorf(locales.EngineKerberosNtlmFallback, locales.Params{"spn": s.spn})
	}
	return output, nil
}

func (s *windowsSession) Close() {
	s.context.Release()
	s.credentials.Release()
}
