package proxy

import (
	"sync"
	"time"
)

const (
	settingsLifetime = 30 * time.Second

	SocksKey    = "socks"
	SourceGnome = "gnome"
	SourceKDE   = "kde"
)

type Settings struct {
	Servers              map[string]string
	Bypass               string
	PAC                  string
	Source               string
	OverridesEnvironment bool
}

var cache struct {
	mu       sync.Mutex
	loadedAt time.Time
	settings Settings
	found    bool
}

func Current() (Settings, bool) {
	cache.mu.Lock()
	defer cache.mu.Unlock()
	if time.Since(cache.loadedAt) > settingsLifetime {
		cache.settings, cache.found = read()
		cache.loadedAt = time.Now()
	}
	return cache.settings, cache.found
}
