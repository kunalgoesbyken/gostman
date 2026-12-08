package engine

import (
	"context"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

type AWSCredentials struct {
	AccessKey    string
	SecretKey    string
	SessionToken string
	Region       string
}

var errAWSUnavailable = MarkUnavailable(locales.Errorf(locales.EngineAwsUnavailable, nil))

type AWSProfiles interface {
	Credentials(ctx context.Context, profile string) (AWSCredentials, error)
	Region(profile string) (string, error)
	Issued() []string
}

func withAWSProfile(ctx context.Context, r Request, policy Policy) (Request, error) {
	if r.Auth.Type != authAWSV4 {
		return r, nil
	}
	expansion, err := newSubstitution(r.Variables)
	if err != nil {
		return r, err
	}
	config := r.Auth.AWS
	profile := strings.TrimSpace(expansion.apply(config.Profile))
	if profile == "" {
		return r, nil
	}
	if len(expansion.missing) > 0 {
		return r, withUnresolved(locales.Errorf(locales.EngineRequestNotDefined, locales.Params{"names": placeholdersOf(expansion.missing), "count": len(expansion.missing)}), expansion.missing)
	}
	typedKeys := strings.TrimSpace(expansion.apply(config.AccessKey)) != "" && expansion.apply(config.SecretKey) != ""
	typedRegion := strings.TrimSpace(expansion.apply(config.Region)) != ""
	if typedKeys && typedRegion {
		return r, nil
	}
	if policy.AWSProfiles == nil {
		return r, errAWSUnavailable
	}
	if !typedKeys {
		issued, err := policy.AWSProfiles.Credentials(ctx, profile)
		if err != nil {
			return r, err
		}
		config.AccessKey, config.SecretKey, config.SessionToken = issued.AccessKey, issued.SecretKey, issued.SessionToken
		if !typedRegion {
			config.Region = issued.Region
		}
	} else {
		region, err := policy.AWSProfiles.Region(profile)
		if err != nil {
			return r, err
		}
		config.Region = region
	}
	r.Auth.AWS = config
	return r, nil
}
