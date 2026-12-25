package runner

import (
	"fmt"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const authNone = "none"

var knownMethods = []string{
	"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "TRACE", "CONNECT", engine.MethodQuery,
	"PROPFIND", "PROPPATCH", "MKCOL", "COPY", "MOVE", "LOCK", "UNLOCK", "REPORT", "SEARCH",
	"GRAPHQL", grpcMethod, mcpMethod, "TCP", "UDP", "NATS",
}

var knownBodyTypes = []string{
	engine.BodyNone, engine.BodyJSON, engine.BodyText, engine.BodyXML, engine.BodyForm, engine.BodyMultipart, engine.BodyBinary, engine.BodySOAP, engine.BodyHex,
}

var knownAuthTypes = []string{
	engine.AuthBasic, engine.AuthBearer, engine.AuthAPIKey, engine.AuthOAuth1, engine.AuthOAuth2, engine.AuthAWSV4,
	engine.AuthDigest, engine.AuthNTLM, engine.AuthKerberos, engine.AuthJWT, engine.AuthASAP, engine.AuthHawk,
	engine.AuthEdgeGrid, engine.AuthInherit, engine.AuthWSSecurity, authNone,
}

func vet(requests []workspace.Request, files map[string]string) []string {
	var doubts []string
	for _, request := range requests {
		place := request.Name
		if file := files[request.Id]; file != "" {
			place = file
		}
		for _, check := range []struct {
			field, value string
			known        []string
			effect       string
		}{
			{"method", strings.ToUpper(strings.TrimSpace(request.Method)), knownMethods, "it is sent as written"},
			{"bodyType", request.BodyType, knownBodyTypes, "the body is sent without a content type"},
			{"auth type", request.Auth.Type, knownAuthTypes, "no credentials are sent"},
		} {
			if check.value != "" && !slices.Contains(check.known, check.value) {
				doubts = append(doubts, fmt.Sprintf("%s: %s %q is not one Gostman knows, so %s", place, check.field, check.value, check.effect))
			}
		}
	}
	return doubts
}
