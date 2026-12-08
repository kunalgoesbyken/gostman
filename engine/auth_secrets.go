package engine

type AuthSecret struct {
	Value       *string
	Placeholder string
	Agent       string
	Scan        string
	Guard       string
}

func (a *Auth) Secrets() []AuthSecret {
	return append([]AuthSecret{
		{&a.Password, "PASSWORD", "auth.password", "auth.password", "password"},
		{&a.Token, "TOKEN", "auth.token", "auth.bearer", "token"},
		{&a.Value, "VALUE", "auth.apiKey", "auth.apiKey", "value"},
		{&a.AWS.SecretKey, "SECRET_KEY", "aws.secretKey", "auth.aws.secretKey", "aws.secretKey"},
		{&a.AWS.SessionToken, "SESSION_TOKEN", "aws.sessionToken", "auth.aws.sessionToken", "aws.sessionToken"},
		{&a.OAuth1.ConsumerSecret, "CONSUMER_SECRET", "oauth1.consumerSecret", "auth.oauth1.consumerSecret", "oauth1.consumerSecret"},
		{&a.OAuth1.Token, "OAUTH1_TOKEN", "oauth1.token", "auth.oauth1.token", "oauth1.token"},
		{&a.OAuth1.TokenSecret, "TOKEN_SECRET", "oauth1.tokenSecret", "auth.oauth1.tokenSecret", "oauth1.tokenSecret"},
		{&a.OAuth1.Verifier, "OAUTH1_VERIFIER", "oauth1.verifier", "auth.oauth1.verifier", "oauth1.verifier"},
		{&a.OAuth1.PrivateKey, "PRIVATE_KEY", "oauth1.privateKey", "auth.oauth1.privateKey", "oauth1.privateKey"},
		{&a.EdgeGrid.ClientToken, "EDGEGRID_CLIENT_TOKEN", "edgegrid.clientToken", "auth.edgegrid.clientToken", "edgegrid.clientToken"},
		{&a.EdgeGrid.ClientSecret, "EDGEGRID_SECRET", "edgegrid.clientSecret", "auth.edgegrid.clientSecret", "edgegrid.clientSecret"},
		{&a.EdgeGrid.AccessToken, "EDGEGRID_TOKEN", "edgegrid.accessToken", "auth.edgegrid.accessToken", "edgegrid.accessToken"},
		{&a.JWT.Secret, "JWT_SECRET", "jwt.secret", "auth.jwt.secret", "jwt.secret"},
		{&a.JWT.PrivateKey, "JWT_PRIVATE_KEY", "jwt.privateKey", "auth.jwt.privateKey", "jwt.privateKey"},
		{&a.ASAP.PrivateKey, "ASAP_PRIVATE_KEY", "asap.privateKey", "auth.asap.privateKey", "asap.privateKey"},
		{&a.Hawk.Key, "HAWK_KEY", "hawk.key", "auth.hawk.key", "hawk.key"},
		{&a.WSSecurity.Password, "WSSECURITY_PASSWORD", "wssecurity.password", "auth.wssecurity.password", "wssecurity.password"},
		{&a.Kerberos.Password, "KERBEROS_PASSWORD", "kerberos.password", "auth.kerberos.password", "kerberos.password"},
	}, a.OAuth2.Secrets()...)
}

func (c *OAuth2) Secrets() []AuthSecret {
	return []AuthSecret{
		{&c.ClientSecret, "CLIENT_SECRET", "oauth.clientSecret", "auth.oauth2.clientSecret", "clientSecret"},
		{&c.Password, "OAUTH_PASSWORD", "oauth.password", "auth.oauth2.password", "oauthSecret"},
		{&c.AccessToken, "OAUTH_ACCESS_TOKEN", "oauth.accessToken", "auth.oauth2.accessToken", "accessToken"},
		{&c.RefreshToken, "OAUTH_REFRESH_TOKEN", "oauth.refreshToken", "auth.oauth2.refreshToken", "refreshToken"},
		{&c.IDToken, "OAUTH_ID_TOKEN", "oauth.idToken", "auth.oauth2.idToken", "idToken"},
	}
}
