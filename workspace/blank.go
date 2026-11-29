package workspace

import "github.com/kunalgoesbyken/gostman/engine"

var blankAuth = engine.Auth{OAuth2: engine.OAuth2{Grant: defaultGrant, PKCE: true}}

func BlankRequest(id string) Request {
	return Request{Id: id, Auth: blankAuth}
}

func IsBlankAuth(auth engine.Auth) bool {
	return auth == blankAuth
}
