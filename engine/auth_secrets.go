package engine

type AuthSecret struct {
	Name  string
	Value *string
}

func (a *Auth) Secrets() []AuthSecret {
	return append([]AuthSecret{
		{"password", &a.Password},
		{"token", &a.Token},
		{"apiKey", &a.Value},
		{"aws.secretKey", &a.AWS.SecretKey},
		{"aws.sessionToken", &a.AWS.SessionToken},
		{"oauth1.consumerSecret", &a.OAuth1.ConsumerSecret},
		{"oauth1.token", &a.OAuth1.Token},
		{"oauth1.tokenSecret", &a.OAuth1.TokenSecret},
		{"oauth1.verifier", &a.OAuth1.Verifier},
		{"oauth1.privateKey", &a.OAuth1.PrivateKey},
		{"edgegrid.clientToken", &a.EdgeGrid.ClientToken},
		{"edgegrid.clientSecret", &a.EdgeGrid.ClientSecret},
		{"edgegrid.accessToken", &a.EdgeGrid.AccessToken},
		{"jwt.secret", &a.JWT.Secret},
		{"jwt.privateKey", &a.JWT.PrivateKey},
		{"asap.privateKey", &a.ASAP.PrivateKey},
		{"hawk.key", &a.Hawk.Key},
		{"wssecurity.password", &a.WSSecurity.Password},
		{"kerberos.password", &a.Kerberos.Password},
	}, a.OAuth2.Secrets()...)
}

func (c *OAuth2) Secrets() []AuthSecret {
	return []AuthSecret{
		{"oauth2.clientSecret", &c.ClientSecret},
		{"oauth2.password", &c.Password},
		{"oauth2.accessToken", &c.AccessToken},
		{"oauth2.refreshToken", &c.RefreshToken},
		{"oauth2.idToken", &c.IDToken},
	}
}
