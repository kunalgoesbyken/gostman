package awscreds

import (
	"context"
	"slices"
	"sync"
	"time"

	"golang.org/x/sync/singleflight"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	keyID          = "aws_access_key_id"
	secretKey      = "aws_secret_access_key"
	sessionToken   = "aws_session_token"
	regionKey      = "region"
	roleKey        = "role_arn"
	processKey     = "credential_process"
	expiryMargin   = time.Minute
	loginCommand   = "aws sso login --profile "
	fileSeparators = ", "
	mostIssued     = 64
)

type Source struct {
	policy   engine.Policy
	commands bool

	flights singleflight.Group
	mu      sync.Mutex
	cache   map[string]cached
	issued  []string
}

type cached struct {
	credentials engine.AWSCredentials
	until       time.Time
}

func New(policy engine.Policy, commands bool) *Source {
	return &Source{
		policy:   engine.Policy{Network: policy.Network},
		commands: commands,
		cache:    map[string]cached{},
	}
}

func lookup(name string) (settings, profiles, error) {
	loaded, err := loadProfiles()
	if err != nil {
		return nil, profiles{}, err
	}
	chosen, found := loaded.named[name]
	if !found {
		return nil, profiles{}, locales.Errorf(locales.EngineAwsProfileNotFound, locales.Params{"profile": name, "files": loaded.paths})
	}
	return chosen, loaded, nil
}

func (s *Source) Region(name string) (string, error) {
	chosen, _, err := lookup(name)
	return chosen[regionKey], err
}

func (s *Source) Credentials(ctx context.Context, name string) (engine.AWSCredentials, error) {
	chosen, loaded, err := lookup(name)
	if err != nil {
		return engine.AWSCredentials{}, err
	}
	flight := s.flights.DoChan(name, func() (any, error) {
		credentials, err := s.resolve(context.WithoutCancel(ctx), name, chosen, loaded)
		if err != nil {
			return nil, err
		}
		credentials.Region = chosen[regionKey]
		s.remember(credentials)
		return credentials, nil
	})
	select {
	case result := <-flight:
		if result.Err != nil {
			return engine.AWSCredentials{}, result.Err
		}
		return result.Val.(engine.AWSCredentials), nil
	case <-ctx.Done():
		return engine.AWSCredentials{}, ctx.Err()
	}
}

func (s *Source) resolve(ctx context.Context, name string, chosen settings, loaded profiles) (engine.AWSCredentials, error) {
	switch {
	case chosen[roleKey] != "":
		return engine.AWSCredentials{}, locales.Errorf(locales.EngineAwsRoleUnsupported, locales.Params{"profile": name})
	case usesSSO(chosen):
		return s.fromSSO(ctx, name, chosen, loaded)
	case chosen[keyID] != "" || chosen[secretKey] != "":
		return fromKeys(name, chosen)
	case chosen[processKey] != "":
		return s.fromProcess(ctx, name, chosen[processKey])
	}
	return engine.AWSCredentials{}, locales.Errorf(locales.EngineAwsProfileEmpty, locales.Params{"profile": name})
}

func fromKeys(name string, chosen settings) (engine.AWSCredentials, error) {
	if chosen[keyID] == "" || chosen[secretKey] == "" {
		return engine.AWSCredentials{}, locales.Errorf(locales.EngineAwsProfileEmpty, locales.Params{"profile": name})
	}
	return engine.AWSCredentials{AccessKey: chosen[keyID], SecretKey: chosen[secretKey], SessionToken: chosen[sessionToken]}, nil
}

func (s *Source) recall(key string) (engine.AWSCredentials, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, found := s.cache[key]
	if !found || !time.Now().Add(expiryMargin).Before(entry.until) {
		delete(s.cache, key)
		return engine.AWSCredentials{}, false
	}
	return entry.credentials, true
}

func (s *Source) keep(key string, credentials engine.AWSCredentials, until time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cache[key] = cached{credentials: credentials, until: until}
}

func (s *Source) remember(credentials engine.AWSCredentials) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, value := range []string{credentials.SecretKey, credentials.SessionToken} {
		if value != "" && !slices.Contains(s.issued, value) {
			s.issued = append(s.issued, value)
		}
	}
	if excess := len(s.issued) - mostIssued; excess > 0 {
		s.issued = slices.Delete(s.issued, 0, excess)
	}
}

func (s *Source) Issued() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	values := slices.Clone(s.issued)
	slices.Sort(values)
	return values
}
