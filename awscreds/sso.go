package awscreds

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	ssoSessionKey  = "sso_session"
	ssoStartKey    = "sso_start_url"
	ssoRegionKey   = "sso_region"
	ssoAccountKey  = "sso_account_id"
	ssoRoleKey     = "sso_role_name"
	ssoCacheFolder = "sso"
	ssoCacheSub    = "cache"
	ssoBearer      = "x-amz-sso_bearer_token"
	ssoPath        = "/federation/credentials"
	endpointSSO    = "AWS_ENDPOINT_URL_SSO"
	endpointAll    = "AWS_ENDPOINT_URL"
	portalTemplate = "https://portal.sso.%s.%s"
	portalDomain   = "amazonaws.com"
	chinaDomain    = "amazonaws.com.cn"
	chinaPrefix    = "cn-"
	portalTimeout  = 20 * time.Second
	maxPortalBody  = 1 << 20
	detailLimit    = 200
)

var tokenTimeLayouts = []string{time.RFC3339, "2006-01-02T15:04:05UTC", "2006-01-02T15:04:05"}

type ssoIdentity struct {
	cacheKey string
	region   string
	account  string
	role     string
}

type cachedToken struct {
	AccessToken string `json:"accessToken"`
	ExpiresAt   string `json:"expiresAt"`
}

func usesSSO(chosen settings) bool {
	return chosen[ssoSessionKey] != "" || chosen[ssoStartKey] != "" || chosen[ssoAccountKey] != "" || chosen[ssoRoleKey] != ""
}

func ssoIdentityOf(name string, chosen settings, loaded profiles) (ssoIdentity, error) {
	identity := ssoIdentity{account: chosen[ssoAccountKey], role: chosen[ssoRoleKey]}
	var missing []string
	if session := chosen[ssoSessionKey]; session != "" {
		values, found := loaded.sessions[session]
		if !found {
			missing = append(missing, "[sso-session "+session+"]")
		}
		identity.cacheKey, identity.region = session, values[ssoRegionKey]
		if identity.region == "" && found {
			missing = append(missing, ssoRegionKey)
		}
	} else {
		identity.cacheKey, identity.region = chosen[ssoStartKey], chosen[ssoRegionKey]
		for key, value := range map[string]string{ssoStartKey: identity.cacheKey, ssoRegionKey: identity.region} {
			if value == "" {
				missing = append(missing, key)
			}
		}
	}
	for key, value := range map[string]string{ssoAccountKey: identity.account, ssoRoleKey: identity.role} {
		if value == "" {
			missing = append(missing, key)
		}
	}
	slices.Sort(missing)
	if len(missing) > 0 {
		return identity, locales.Errorf(locales.EngineAwsSsoIncomplete, locales.Params{"profile": name, "missing": missing})
	}
	return identity, nil
}

func loginNeeded(name string) error {
	return locales.Errorf(locales.EngineAwsSsoLogin, locales.Params{"profile": name, "command": loginCommand + name})
}

func tokenPath(cacheKey string) (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	digest := sha1.Sum([]byte(cacheKey))
	return filepath.Join(home, awsFolder, ssoCacheFolder, ssoCacheSub, hex.EncodeToString(digest[:])+".json"), nil
}

func parseExpiry(text string) (time.Time, bool) {
	for _, layout := range tokenTimeLayouts {
		if parsed, err := time.Parse(layout, text); err == nil {
			return parsed, true
		}
	}
	return time.Time{}, false
}

func readToken(name string, identity ssoIdentity) (string, error) {
	path, err := tokenPath(identity.cacheKey)
	if err != nil {
		return "", err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return "", loginNeeded(name)
	}
	var token cachedToken
	if json.Unmarshal(data, &token) != nil || token.AccessToken == "" {
		return "", loginNeeded(name)
	}
	expiry, valid := parseExpiry(token.ExpiresAt)
	if !valid || !time.Now().Before(expiry) {
		return "", loginNeeded(name)
	}
	return token.AccessToken, nil
}

func portalAddress(region string) string {
	for _, variable := range []string{endpointSSO, endpointAll} {
		if value := strings.TrimSpace(os.Getenv(variable)); value != "" {
			return strings.TrimRight(value, "/")
		}
	}
	domain := portalDomain
	if strings.HasPrefix(region, chinaPrefix) {
		domain = chinaDomain
	}
	return fmt.Sprintf(portalTemplate, region, domain)
}

func (s *Source) fromSSO(ctx context.Context, name string, chosen settings, loaded profiles) (engine.AWSCredentials, error) {
	identity, err := ssoIdentityOf(name, chosen, loaded)
	if err != nil {
		return engine.AWSCredentials{}, err
	}
	key := strings.Join([]string{"sso", identity.cacheKey, identity.account, identity.role}, "\x00")
	if credentials, found := s.recall(key); found {
		return credentials, nil
	}
	token, err := readToken(name, identity)
	if err != nil {
		return engine.AWSCredentials{}, err
	}
	credentials, until, err := s.portal(ctx, name, identity, token)
	if err != nil {
		return engine.AWSCredentials{}, err
	}
	s.keep(key, credentials, until)
	return credentials, nil
}

func (s *Source) portal(ctx context.Context, name string, identity ssoIdentity, token string) (engine.AWSCredentials, time.Time, error) {
	query := url.Values{"account_id": {identity.account}, "role_name": {identity.role}}
	ctx, cancel := context.WithTimeout(ctx, portalTimeout)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, portalAddress(identity.region)+ssoPath+"?"+query.Encode(), nil)
	if err != nil {
		return engine.AWSCredentials{}, time.Time{}, portalFailure(name, err.Error())
	}
	request.Header.Set(ssoBearer, token)
	request.Header.Set("Accept", "application/json")
	answer, err := (&http.Client{Transport: s.policy.Transport(false)}).Do(request)
	if err != nil {
		return engine.AWSCredentials{}, time.Time{}, portalFailure(name, err.Error())
	}
	defer answer.Body.Close()
	body, err := io.ReadAll(io.LimitReader(answer.Body, maxPortalBody))
	if err != nil {
		return engine.AWSCredentials{}, time.Time{}, portalFailure(name, err.Error())
	}
	if answer.StatusCode == http.StatusUnauthorized {
		return engine.AWSCredentials{}, time.Time{}, loginNeeded(name)
	}
	if answer.StatusCode != http.StatusOK {
		return engine.AWSCredentials{}, time.Time{}, portalFailure(name, "HTTP "+answer.Status+messageOf(body))
	}
	return readRoleCredentials(name, body)
}

func messageOf(body []byte) string {
	var failure struct {
		Message string `json:"message"`
	}
	if json.Unmarshal(body, &failure) != nil || failure.Message == "" {
		return ""
	}
	return ": " + clip(failure.Message)
}

func clip(text string) string {
	if len(text) > detailLimit {
		return text[:detailLimit]
	}
	return text
}

func portalFailure(name, detail string) error {
	return locales.Errorf(locales.EngineAwsSsoPortal, locales.Params{"profile": name, "detail": detail})
}

func readRoleCredentials(name string, body []byte) (engine.AWSCredentials, time.Time, error) {
	var payload struct {
		RoleCredentials struct {
			AccessKeyID     string  `json:"accessKeyId"`
			SecretAccessKey string  `json:"secretAccessKey"`
			SessionToken    string  `json:"sessionToken"`
			Expiration      float64 `json:"expiration"`
		} `json:"roleCredentials"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return engine.AWSCredentials{}, time.Time{}, portalFailure(name, "the answer could not be read")
	}
	received := payload.RoleCredentials
	if received.AccessKeyID == "" || received.SecretAccessKey == "" {
		return engine.AWSCredentials{}, time.Time{}, portalFailure(name, "the answer has no credentials")
	}
	until := time.UnixMilli(int64(received.Expiration))
	if received.Expiration <= 0 || !time.Now().Before(until) {
		return engine.AWSCredentials{}, time.Time{}, locales.Errorf(locales.EngineAwsCredentialsExpired, locales.Params{"profile": name})
	}
	return engine.AWSCredentials{AccessKey: received.AccessKeyID, SecretKey: received.SecretAccessKey, SessionToken: received.SessionToken}, until, nil
}
