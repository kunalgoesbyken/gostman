package engine

import "github.com/kunalgoesbyken/gostman/locales"

const MethodQuery = "QUERY"

type Auth struct {
	Type     string `json:"type"`
	Username string `json:"username"`
	Password string `json:"password"`
	Token    string `json:"token"`
	Key      string `json:"key"`
	Value    string `json:"value"`
	In       string `json:"in"`
	OAuth2   OAuth2 `json:"oauth2"`

	Domain     string         `json:"domain" default:"unset"`
	AWS        AWSAuth        `json:"aws" default:"unset"`
	OAuth1     OAuth1Auth     `json:"oauth1" default:"unset"`
	EdgeGrid   EdgeGridAuth   `json:"edgegrid" default:"unset"`
	JWT        JWTAuth        `json:"jwt" default:"unset"`
	ASAP       ASAPAuth       `json:"asap" default:"unset"`
	Hawk       HawkAuth       `json:"hawk" default:"unset"`
	WSSecurity WSSecurityAuth `json:"wssecurity" default:"unset"`
	Kerberos   KerberosAuth   `json:"kerberos" default:"unset"`
}

type OAuth2 struct {
	Grant            string `json:"grant"`
	AuthURL          string `json:"authUrl"`
	TokenURL         string `json:"tokenUrl"`
	ClientID         string `json:"clientId"`
	ClientSecret     string `json:"clientSecret"`
	Scope            string `json:"scope"`
	Username         string `json:"username"`
	Password         string `json:"password"`
	CallbackURL      string `json:"callbackUrl"`
	CredentialsIn    string `json:"credentialsIn"`
	PKCE             bool   `json:"pkce"`
	HeaderPrefix     string `json:"headerPrefix"`
	AccessToken      string `json:"accessToken"`
	RefreshToken     string `json:"refreshToken"`
	ExpiresAt        int64  `json:"expiresAt"`
	Resource         string `json:"resource"`
	Params           string `json:"params"`
	Issuer           string `json:"issuer"`
	DeviceURL        string `json:"deviceUrl"`
	SendIDToken      bool   `json:"sendIdToken"`
	IDToken          string `json:"idToken"`
	TokenEnvironment string `json:"tokenEnvironment"`
}

const NoTimeoutMs = -1

type Options struct {
	TimeoutMs         int  `json:"timeoutMs"`
	NoFollowRedirects bool `json:"noFollowRedirects"`
	InsecureTLS       bool `json:"insecureTLS"`

	InsecureServer string `json:"insecureServer,omitempty" default:"unset"`

	Stream           bool `json:"stream"`
	StreamReconnect  bool `json:"streamReconnect"`
	StreamMaxEvents  int  `json:"streamMaxEvents"`
	StreamMaxSeconds int  `json:"streamMaxSeconds"`

	SkipCookies    bool `json:"skipCookies"`
	DiscardCookies bool `json:"discardCookies"`

	HTTPVersion  HTTPVersion  `json:"httpVersion"`
	RPCTransport RPCTransport `json:"rpcTransport"`

	Conditions Conditions `json:"conditions,omitzero" default:"unset"`
	Proxy      Proxy      `json:"proxy,omitzero" default:"unset"`

	SocketIOPath string `json:"socketIoPath"`
	SocketIOAuth string `json:"socketIoAuth"`
}

type Request struct {
	Method           string       `json:"method"`
	URL              string       `json:"url"`
	Headers          string       `json:"headers"`
	QueryParams      string       `json:"queryParams"`
	Body             string       `json:"body"`
	BodyType         string       `json:"bodyType"`
	GraphqlQuery     string       `json:"graphqlQuery"`
	GraphqlVariables string       `json:"graphqlVariables"`
	Auth             Auth         `json:"auth"`
	Variables        string       `json:"variables"`
	Options          Options      `json:"options"`
	Cookies          []CookieInfo `json:"cookies"`
	Inherited        []Layer      `json:"inherited,omitempty"`
}

type HeaderEntry struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type CookieInfo struct {
	Name     string `json:"name"`
	Value    string `json:"value"`
	Domain   string `json:"domain"`
	Path     string `json:"path"`
	Expires  string `json:"expires"`
	Secure   bool   `json:"secure"`
	HttpOnly bool   `json:"httpOnly"`
	HostOnly bool   `json:"hostOnly"`
	Expired  bool   `json:"expired"`
	SameSite string `json:"sameSite,omitempty"`
	Disabled bool   `json:"disabled,omitempty"`
}

type PreparedPart struct {
	Name        string  `json:"name"`
	Value       string  `json:"value,omitempty"`
	File        *string `json:"file,omitzero"`
	ContentType string  `json:"contentType,omitempty"`
	Size        int64   `json:"size,omitempty"`
}

type Prepared struct {
	Method      string         `json:"method"`
	URL         string         `json:"url"`
	Headers     []HeaderEntry  `json:"headers"`
	Body        string         `json:"body"`
	Parts       []PreparedPart `json:"parts,omitempty"`
	File        string         `json:"file,omitempty"`
	HTTPVersion string         `json:"httpVersion,omitempty"`
	Negotiate   bool           `json:"negotiate,omitempty"`
	Proxy       *PreparedProxy `json:"proxy,omitempty"`
	Unresolved  []string       `json:"unresolved,omitempty"`

	body       []byte
	stream     *bodyStream
	credential string
}

const (
	EncodingUTF8   = "utf8"
	EncodingBase64 = "base64"
)

const (
	ErrorConfig      = "config"
	ErrorNetwork     = "network"
	ErrorTimeout     = "timeout"
	ErrorCancelled   = "cancelled"
	ErrorBlocked     = "blocked"
	ErrorUnavailable = "unavailable"
	ErrorInternal    = "internal"
)

func (r Response) TimedOut() bool {
	return r.Error == ErrorTimeout
}

type Response struct {
	Status       string         `json:"status"`
	StatusCode   int            `json:"statusCode"`
	Headers      []HeaderEntry  `json:"headers"`
	Cookies      []CookieInfo   `json:"cookies"`
	Body         string         `json:"body"`
	BodyEncoding string         `json:"bodyEncoding"`
	Charset      string         `json:"charset,omitempty"`
	Original     string         `json:"original,omitempty"`
	ContentType  string         `json:"contentType"`
	Size         int64          `json:"size"`
	DurationMs   int64          `json:"durationMs"`
	URL          string         `json:"url"`
	Truncated    bool           `json:"truncated"`
	Error        string         `json:"error"`
	Protocol     string         `json:"protocol,omitempty"`
	StreamEnd    string         `json:"streamEnd,omitempty"`
	Timeline     *Timeline      `json:"timeline,omitempty"`
	Sent         *SentBody      `json:"sent,omitempty"`
	Request      *SentRequest   `json:"request,omitempty"`
	Simulated    *Simulated     `json:"simulated,omitempty"`
	Proxy        *ProxyDecision `json:"proxy,omitempty"`
	Incomplete   *Incomplete    `json:"incomplete,omitempty"`

	Failed        bool           `json:"failed,omitempty"`
	Notifications []Notification `json:"notifications,omitempty"`
	Unresolved    []string       `json:"unresolved,omitempty"`
	OutputSchema  string         `json:"outputSchema,omitempty"`

	Localized *locales.Message `json:"localized,omitempty"`
}

type SentBody struct {
	Body         string `json:"body"`
	BodyEncoding string `json:"bodyEncoding"`
	ContentType  string `json:"contentType"`
	Size         int64  `json:"size"`
	Truncated    bool   `json:"truncated"`
}

type SentPart struct {
	Name        string `json:"name"`
	Value       string `json:"value,omitempty"`
	FileName    string `json:"fileName,omitempty"`
	ContentType string `json:"contentType,omitempty"`
	Size        int64  `json:"size"`
}

type SentRequest struct {
	Method      string           `json:"method"`
	URL         string           `json:"url"`
	Headers     []TimelineHeader `json:"headers"`
	Auth        string           `json:"auth,omitempty"`
	BodyType    string           `json:"bodyType,omitempty"`
	Body        *SentBody        `json:"body,omitempty"`
	File        string           `json:"file,omitempty"`
	Parts       []SentPart       `json:"parts,omitempty"`
	Omitted     int              `json:"omitted,omitempty"`
	Environment string           `json:"environment,omitempty"`
}

type Notification struct {
	Method string `json:"method"`
	Params string `json:"params,omitempty"`
	AtMs   int64  `json:"atMs"`
}
