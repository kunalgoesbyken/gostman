package engine

import (
	"context"
	"encoding/base64"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	AuthKerberos = "kerberos"

	negotiateScheme   = "negotiate"
	negotiateLegs     = 4
	negotiateTokenCap = 64 << 10
	spnService        = "HTTP/"
	spnSeparator      = "/"
	spnRealmMark      = "@"
)

type KerberosAuth struct {
	Username string `json:"username"`
	Password string `json:"password"`
	Realm    string `json:"realm"`
	SPN      string `json:"spn"`
	Keytab   string `json:"keytab"`
}

type KerberosSpec struct {
	SPN      string
	Username string
	Password string
	Realm    string
	Keytab   []byte
}

type KerberosSession interface {
	Step(token []byte) ([]byte, error)
	Close()
}

type KerberosProvider func(KerberosSpec) (KerberosSession, error)

type contextSession struct {
	KerberosSession
	ctx     context.Context
	running sync.WaitGroup
}

func openKerberos(ctx context.Context, provider KerberosProvider, spec KerberosSpec) (KerberosSession, error) {
	session, err := untilDone(ctx, func() (KerberosSession, error) { return provider(spec) }, KerberosSession.Close)
	if err != nil {
		return nil, err
	}
	return &contextSession{KerberosSession: session, ctx: ctx}, nil
}

func (s *contextSession) Step(token []byte) ([]byte, error) {
	s.running.Add(1)
	return untilDone(s.ctx, func() ([]byte, error) {
		defer s.running.Done()
		return s.KerberosSession.Step(token)
	}, nil)
}

func (s *contextSession) Close() {
	go func() {
		s.running.Wait()
		s.KerberosSession.Close()
	}()
}

func untilDone[T any](ctx context.Context, call func() (T, error), release func(T)) (T, error) {
	type outcome struct {
		value T
		err   error
	}
	done := make(chan outcome, 1)
	go func() {
		value, err := call()
		done <- outcome{value, err}
	}()
	select {
	case finished := <-done:
		return finished.value, finished.err
	case <-ctx.Done():
		if release != nil {
			go func() {
				if finished := <-done; finished.err == nil {
					release(finished.value)
				}
			}()
		}
		var none T
		return none, context.Cause(ctx)
	}
}

var (
	errKerberosUnavailable = MarkUnavailable(locales.Errorf(locales.EngineKerberosUnavailable, nil))

	ErrKerberosUntrusted = locales.Errorf(locales.EngineKerberosUntrusted, nil)

	ErrKerberosAgentOff = MarkUnavailable(locales.Errorf(locales.EngineKerberosAgentOff, nil))
)

func NegotiateAuth(basic Auth) Auth {
	auth := Auth{Type: AuthKerberos}
	if basic.Type == AuthBasic {
		auth.Kerberos = KerberosAuth{Username: basic.Username, Password: basic.Password}
	}
	return auth
}

type negotiateFailure struct {
	err error
}

func (f negotiateFailure) Error() string { return f.err.Error() }

func (f negotiateFailure) Unwrap() error { return f.err }

func negotiateError(code locales.Code, params locales.Params) error {
	return negotiateFailure{locales.Errorf(code, params)}
}

func negotiateCause(err error) error {
	if locales.Find(err) != nil {
		return negotiateFailure{err}
	}
	return negotiateFailure{locales.Wrap(locales.EngineKerberosProvider, nil, err)}
}

func (p Policy) checkKerberos(r Request) error {
	if r.Auth.Type != AuthKerberos || p.Kerberos != nil {
		return nil
	}
	return p.kerberosRefusal()
}

func (p Policy) kerberosRefusal() error {
	if p.KerberosRefusal != nil {
		return p.KerberosRefusal
	}
	return errKerberosUnavailable
}

func negotiateRoute(config KerberosAuth, policy Policy, base http.RoundTripper) http.RoundTripper {
	return negotiateRoundTripper{base: base, policy: policy, config: config}
}

type negotiateRoundTripper struct {
	base   http.RoundTripper
	policy Policy
	config KerberosAuth
}

func (t negotiateRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	response, err := t.base.RoundTrip(req)
	if err != nil || response.StatusCode != http.StatusUnauthorized {
		return response, err
	}
	if _, offered := negotiateChallenge(response.Header.Values(headerWWWAuthenticate)); !offered {
		return response, nil
	}
	session, err := t.open(req.Context(), req.URL)
	if err != nil {
		response.Body.Close()
		return nil, err
	}
	defer session.Close()
	return t.negotiate(req, response, session)
}

func (t negotiateRoundTripper) open(ctx context.Context, target *url.URL) (KerberosSession, error) {
	spn, err := negotiateSPN(t.config.SPN, target)
	if err != nil {
		return nil, err
	}
	if err := t.policy.refusal(spnHost(spn)); err != nil {
		return nil, negotiateCause(err)
	}
	keytab, err := t.keytab()
	if err != nil {
		return nil, err
	}
	session, err := openKerberos(ctx, t.policy.Kerberos, KerberosSpec{SPN: spn, Username: t.config.Username, Password: t.config.Password, Realm: t.config.Realm, Keytab: keytab})
	if err != nil {
		return nil, negotiateCause(err)
	}
	return session, nil
}

func (t negotiateRoundTripper) keytab() ([]byte, error) {
	if strings.TrimSpace(t.config.Keytab) == "" {
		return nil, nil
	}
	if t.policy.ReadFile == nil {
		return nil, negotiateError(locales.EngineKerberosKeytabUnavailable, nil)
	}
	data, err := t.policy.ReadFile(strings.TrimSpace(t.config.Keytab))
	if err != nil {
		return nil, negotiateCause(err)
	}
	return data, nil
}

func (t negotiateRoundTripper) negotiate(req *http.Request, challenge *http.Response, session KerberosSession) (*http.Response, error) {
	for range negotiateLegs {
		serverToken, err := negotiateReply(challenge.Header.Values(headerWWWAuthenticate))
		if err != nil {
			challenge.Body.Close()
			return nil, err
		}
		output, err := session.Step(serverToken)
		if err != nil {
			challenge.Body.Close()
			return nil, negotiateCause(err)
		}
		if len(output) == 0 {
			challenge.Body.Close()
			return nil, negotiateError(locales.EngineKerberosNoToken, nil)
		}
		retry, _, err := replay(req, false)
		if err != nil || (req.Body != nil && req.Body != http.NoBody && req.GetBody == nil) {
			challenge.Body.Close()
			return nil, negotiateError(locales.EngineKerberosUnreplayable, nil)
		}
		io.Copy(io.Discard, io.LimitReader(challenge.Body, challengeDrain))
		challenge.Body.Close()
		retry.Header.Set(headerAuthorization, "Negotiate "+base64.StdEncoding.EncodeToString(output))
		response, err := t.base.RoundTrip(retry)
		if err != nil {
			return nil, err
		}
		reply, offered := negotiateChallenge(response.Header.Values(headerWWWAuthenticate))
		switch {
		case response.StatusCode == http.StatusUnauthorized && offered && reply != "":
			challenge = response
		case response.StatusCode == http.StatusUnauthorized:
			return response, nil
		default:
			return t.confirm(response, session)
		}
	}
	challenge.Body.Close()
	return nil, negotiateError(locales.EngineKerberosTooManyRounds, locales.Params{"count": negotiateLegs})
}

func (t negotiateRoundTripper) confirm(response *http.Response, session KerberosSession) (*http.Response, error) {
	final, err := negotiateReply(response.Header.Values(headerWWWAuthenticate))
	if err != nil {
		response.Body.Close()
		return nil, err
	}
	if len(final) == 0 {
		return response, nil
	}
	if _, err := session.Step(final); err != nil {
		response.Body.Close()
		return nil, negotiateFailure{locales.Wrap(locales.EngineKerberosServerNotVerified, nil, err)}
	}
	return response, nil
}

func negotiateReply(values []string) ([]byte, error) {
	encoded, offered := negotiateChallenge(values)
	if !offered || encoded == "" {
		return nil, nil
	}
	if len(encoded) > negotiateTokenCap {
		return nil, negotiateError(locales.EngineKerberosBadToken, nil)
	}
	token, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, negotiateError(locales.EngineKerberosBadToken, nil)
	}
	return token, nil
}

func negotiateChallenge(values []string) (string, bool) {
	return schemeChallenge(values, negotiateScheme)
}

func schemeChallenge(values []string, wanted string) (string, bool) {
	for _, value := range values {
		for _, element := range splitUnquoted(value, ',') {
			scheme, token, _ := strings.Cut(strings.TrimSpace(element), " ")
			if strings.EqualFold(scheme, wanted) {
				return strings.TrimSpace(token), true
			}
		}
	}
	return "", false
}

func splitUnquoted(text string, separator byte) []string {
	var parts []string
	start, quoted := 0, false
	for at := 0; at < len(text); at++ {
		switch {
		case text[at] == '\\' && quoted:
			at++
		case text[at] == '"':
			quoted = !quoted
		case text[at] == separator && !quoted:
			parts = append(parts, text[start:at])
			start = at + 1
		}
	}
	return append(parts, text[start:])
}

func negotiateSPN(override string, target *url.URL) (string, error) {
	if given := strings.TrimSpace(override); given != "" {
		if !strings.Contains(given, spnSeparator) {
			return "", negotiateError(locales.EngineKerberosBadSpn, locales.Params{"spn": given})
		}
		return given, nil
	}
	return spnService + strings.ToLower(strings.TrimSuffix(target.Hostname(), ".")), nil
}

func spnHost(spn string) string {
	_, rest, _ := strings.Cut(spn, spnSeparator)
	rest, _, _ = strings.Cut(rest, spnRealmMark)
	if host, _, err := net.SplitHostPort(rest); err == nil {
		return strings.ToLower(host)
	}
	return strings.ToLower(rest)
}

func expandedKerberos(config KerberosAuth, substitute func(string) string) KerberosAuth {
	return KerberosAuth{
		Username: substitute(config.Username),
		Password: substitute(config.Password),
		Realm:    substitute(config.Realm),
		SPN:      substitute(config.SPN),
		Keytab:   substitute(config.Keytab),
	}
}
