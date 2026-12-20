package proxy

import (
	"sync"
	"time"

	"golang.org/x/sync/singleflight"
)

const (
	settingsLifetime = 30 * time.Second
	commandTimeout   = 3 * time.Second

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

type reading struct {
	settings Settings
	found    bool
}

var cache struct {
	mu       sync.Mutex
	loadedAt time.Time
	current  reading
	flight   singleflight.Group
}

func Current() (Settings, bool) {
	current, fresh := cached()
	if !fresh {
		loaded, _, _ := cache.flight.Do("", func() (any, error) { return reload(), nil })
		current = loaded.(reading)
	}
	return current.settings, current.found
}

func cached() (reading, bool) {
	cache.mu.Lock()
	defer cache.mu.Unlock()
	return cache.current, time.Since(cache.loadedAt) <= settingsLifetime
}

func reload() reading {
	settings, found := read()
	current := reading{settings, found}
	cache.mu.Lock()
	defer cache.mu.Unlock()
	cache.current, cache.loadedAt = current, time.Now()
	return current
}
