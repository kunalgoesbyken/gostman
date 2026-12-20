//go:build !windows

package kerberos

import (
	"encoding/asn1"
	"fmt"
	"os"
	"strings"
	"time"

	forkasn1 "github.com/jcmturner/gofork/encoding/asn1"
	"github.com/jcmturner/gokrb5/v8/client"
	"github.com/jcmturner/gokrb5/v8/config"
	"github.com/jcmturner/gokrb5/v8/credentials"
	"github.com/jcmturner/gokrb5/v8/crypto"
	"github.com/jcmturner/gokrb5/v8/gssapi"
	"github.com/jcmturner/gokrb5/v8/iana/flags"
	"github.com/jcmturner/gokrb5/v8/iana/keyusage"
	"github.com/jcmturner/gokrb5/v8/iana/nametype"
	"github.com/jcmturner/gokrb5/v8/keytab"
	"github.com/jcmturner/gokrb5/v8/messages"
	"github.com/jcmturner/gokrb5/v8/spnego"
	"github.com/jcmturner/gokrb5/v8/types"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	configVariable = "KRB5_CONFIG"
	cacheVariable  = "KRB5CCNAME"
	defaultConfig  = "/etc/krb5.conf"
	cachePattern   = "/tmp/krb5cc_%d"
	fileCache      = "FILE"
	cacheSeparator = ":"
	tgtService     = "krbtgt"

	negStateCompleted = 0
	negStateRejected  = 2
)

var mutualFlags = []int{gssapi.ContextFlagInteg, gssapi.ContextFlagConf, gssapi.ContextFlagMutual}

type unixSession struct {
	client  *client.Client
	spn     string
	key     types.EncryptionKey
	started bool
	ctime   time.Time
	cusec   int
}

func start(spec engine.KerberosSpec) (engine.KerberosSession, error) {
	if strings.Contains(spec.SPN, realmSeparator) {
		return nil, locales.Errorf(locales.EngineKerberosSpnRealm, locales.Params{"spn": spec.SPN})
	}
	settings, err := loadConfig()
	if err != nil {
		return nil, err
	}
	krb, err := signIn(spec, settings)
	if err != nil {
		return nil, err
	}
	return &unixSession{client: krb, spn: spec.SPN}, nil
}

func loadConfig() (*config.Config, error) {
	path := os.Getenv(configVariable)
	if path == "" {
		path = defaultConfig
	}
	settings, err := config.Load(path)
	if err != nil {
		return nil, locales.Wrap(locales.EngineKerberosConfig, locales.Params{"path": path}, err)
	}
	return settings, nil
}

func signIn(spec engine.KerberosSpec, settings *config.Config) (*client.Client, error) {
	switch {
	case len(spec.Keytab) > 0:
		return withKeytab(spec, settings)
	case spec.Password != "":
		return withPassword(spec, settings)
	}
	return withCache(settings)
}

func principal(spec engine.KerberosSpec, settings *config.Config) (string, string, error) {
	user, realm := splitUser(spec.Username, spec.Realm)
	if user == "" {
		return "", "", locales.Errorf(locales.EngineKerberosNeedUser, nil)
	}
	if realm == "" {
		realm = settings.LibDefaults.DefaultRealm
	}
	return user, strings.ToUpper(realm), nil
}

func withKeytab(spec engine.KerberosSpec, settings *config.Config) (*client.Client, error) {
	user, realm, err := principal(spec, settings)
	if err != nil {
		return nil, err
	}
	table := keytab.New()
	if err := table.Unmarshal(spec.Keytab); err != nil {
		return nil, locales.Wrap(locales.EngineKerberosKeytab, nil, err)
	}
	return login(user, client.NewWithKeytab(user, realm, table, settings))
}

func withPassword(spec engine.KerberosSpec, settings *config.Config) (*client.Client, error) {
	user, realm, err := principal(spec, settings)
	if err != nil {
		return nil, err
	}
	return login(user, client.NewWithPassword(user, realm, spec.Password, settings))
}

func login(user string, krb *client.Client) (*client.Client, error) {
	if err := krb.Login(); err != nil {
		krb.Destroy()
		return nil, locales.Wrap(locales.EngineKerberosLogin, locales.Params{"user": user}, err)
	}
	return krb, nil
}

func cachePath() (string, error) {
	name := os.Getenv(cacheVariable)
	if name == "" {
		return fmt.Sprintf(cachePattern, os.Getuid()), nil
	}
	kind, path, hasKind := strings.Cut(name, cacheSeparator)
	switch {
	case !hasKind || strings.HasPrefix(name, "/"):
		return name, nil
	case strings.EqualFold(kind, fileCache):
		return path, nil
	}
	return "", locales.Errorf(locales.EngineKerberosCacheKind, locales.Params{"cache": name})
}

func withCache(settings *config.Config) (*client.Client, error) {
	path, err := cachePath()
	if err != nil {
		return nil, err
	}
	cache, err := credentials.LoadCCache(path)
	if err != nil {
		return nil, locales.Wrap(locales.EngineKerberosNoTicket, locales.Params{"cache": path}, err)
	}
	realm := cache.DefaultPrincipal.Realm
	entry, found := cache.GetEntry(types.PrincipalName{NameType: nametype.KRB_NT_SRV_INST, NameString: []string{tgtService, realm}})
	switch {
	case !found:
		return nil, locales.Wrap(locales.EngineKerberosNoTicket, locales.Params{"cache": path}, fmt.Errorf("the cache holds no ticket for %s", realm))
	case time.Now().After(entry.EndTime):
		return nil, locales.Wrap(locales.EngineKerberosNoTicket, locales.Params{"cache": path}, fmt.Errorf("the ticket for %s expired at %s", realm, entry.EndTime.Format(time.RFC1123)))
	}
	krb, err := client.NewFromCCache(cache, settings)
	if err != nil {
		return nil, locales.Wrap(locales.EngineKerberosNoTicket, locales.Params{"cache": path}, err)
	}
	return krb, nil
}

func (s *unixSession) Step(token []byte) ([]byte, error) {
	if s.started {
		return nil, s.verify(token)
	}
	s.started = true
	return s.initial()
}

func (s *unixSession) initial() ([]byte, error) {
	ticket, key, err := s.client.GetServiceTicket(s.spn)
	if err != nil {
		return nil, locales.Wrap(locales.EngineKerberosServiceTicket, locales.Params{"spn": s.spn}, err)
	}
	request, err := spnego.NewKRB5TokenAPREQ(s.client, ticket, key, mutualFlags, []int{flags.APOptionMutualRequired})
	if err != nil {
		return nil, err
	}
	if err := request.APReq.DecryptAuthenticator(key); err != nil {
		return nil, err
	}
	body, err := request.Marshal()
	if err != nil {
		return nil, err
	}
	s.key, s.ctime, s.cusec = key, request.APReq.Authenticator.CTime, request.APReq.Authenticator.Cusec
	wrapped := spnego.SPNEGOToken{Init: true, NegTokenInit: spnego.NegTokenInit{MechTypes: []forkasn1.ObjectIdentifier{gssapi.OIDKRB5.OID()}, MechTokenBytes: body}}
	return wrapped.Marshal()
}

func (s *unixSession) verify(token []byte) error {
	choice, found := negotiationToken(token)
	if !found || choice.Tag != tagNegTokenResp {
		return fmt.Errorf("the reply is not a SPNEGO response")
	}
	var response negTokenResp
	if _, err := asn1.Unmarshal(choice.Bytes, &response); err != nil {
		return fmt.Errorf("the SPNEGO response cannot be read: %w", err)
	}
	if response.NegState == negStateRejected {
		return fmt.Errorf("the server rejected the sign-in")
	}
	if len(response.ResponseToken) == 0 && response.NegState == negStateCompleted {
		return nil
	}
	var reply spnego.KRB5Token
	if err := reply.Unmarshal(response.ResponseToken); err != nil {
		return fmt.Errorf("the reply holds no Kerberos message: %w", err)
	}
	if reply.IsKRBError() {
		return fmt.Errorf("the server answered with Kerberos error %d: %s", reply.KRBError.ErrorCode, reply.KRBError.EText)
	}
	if !reply.IsAPRep() {
		return fmt.Errorf("the reply is not a Kerberos AP-REP")
	}
	plain, err := crypto.DecryptEncPart(reply.APRep.EncPart, s.key, keyusage.AP_REP_ENCPART)
	if err != nil {
		return fmt.Errorf("the AP-REP cannot be decrypted with the session key: %w", err)
	}
	var part messages.EncAPRepPart
	if err := part.Unmarshal(plain); err != nil {
		return err
	}
	if !part.CTime.Equal(s.ctime) || part.Cusec != s.cusec {
		return fmt.Errorf("the AP-REP does not answer this request's authenticator")
	}
	return nil
}

func (s *unixSession) Close() {
	s.client.Destroy()
}
