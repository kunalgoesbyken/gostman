package runner

import (
	"maps"
	"sync"

	"github.com/kunalgoesbyken/gostman/engine"
)

type shared struct {
	mu      sync.Mutex
	cookies []engine.CookieInfo
	origins map[string]string
	tokens  tokenCache
	seen    map[string]string
	witness func(engine.Request)
	keeper  func(Request, engine.Response)
	signIn  engine.Token
	issuers func() map[signInProvider]bool
	secrets map[string]string
	marked  map[string]bool
	vouched map[vouch]bool

	witnessMu sync.Mutex
	keeperMu  sync.Mutex
	signInMu  sync.Mutex
}

func newShared() *shared {
	return &shared{cookies: []engine.CookieInfo{}, origins: map[string]string{}, tokens: tokenCache{}, seen: map[string]string{}, vouched: map[vouch]bool{}}
}

func (c *shared) useProviders(stored Collection) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.issuers = sync.OnceValue(func() map[signInProvider]bool { return signInProviders(stored) })
}

func (c *shared) isOnlyProvider(provider signInProvider) bool {
	c.mu.Lock()
	issuers := c.issuers
	c.mu.Unlock()
	if issuers == nil {
		return false
	}
	known := issuers()
	return len(known) == 1 && known[provider]
}

func (c *shared) cookieList() []engine.CookieInfo {
	c.mu.Lock()
	defer c.mu.Unlock()
	return append([]engine.CookieInfo{}, c.cookies...)
}

func (c *shared) tokenList() []engine.OAuth2 {
	c.mu.Lock()
	defer c.mu.Unlock()
	tokens := make([]engine.OAuth2, 0, len(c.tokens))
	for _, token := range c.tokens {
		tokens = append(tokens, token)
	}
	return tokens
}

func (c *shared) keepSecrets(values map[string]string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.secrets = maps.Clone(values)
}

func (c *shared) secretList() map[string]string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return maps.Clone(c.secrets)
}

func (c *shared) publish(values map[string]string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	maps.Copy(c.seen, values)
}

func (c *shared) observedList() map[string]string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return maps.Clone(c.seen)
}

func (c *shared) recall(config engine.OAuth2) engine.OAuth2 {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.tokens.recall(config)
}

func (c *shared) remember(config engine.OAuth2) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.tokens.remember(config)
}

func (c *shared) watch(witness func(engine.Request)) {
	c.witnessMu.Lock()
	defer c.witnessMu.Unlock()
	c.witness = witness
}

func (c *shared) announce(prepared engine.Request) {
	c.witnessMu.Lock()
	defer c.witnessMu.Unlock()
	if c.witness != nil {
		c.witness(prepared)
	}
}

func (c *shared) keepWith(keeper func(Request, engine.Response)) {
	c.keeperMu.Lock()
	defer c.keeperMu.Unlock()
	c.keeper = keeper
}

func (c *shared) keep(request Request, outcome exchange) {
	if outcome.skipped != "" {
		return
	}
	c.keeperMu.Lock()
	keeper := c.keeper
	c.keeperMu.Unlock()
	if keeper != nil {
		keeper(request, outcome.response)
	}
}
