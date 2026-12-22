package rpc

import (
	"net"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/engine/lru"
	"google.golang.org/grpc/connectivity"
)

const (
	maxPooledConnections = 16
	pooledConnectionIdle = 30 * time.Second
)

type poolKey struct {
	network      *engine.Network
	authority    string
	secure       bool
	tls          engine.TLSKey
	blockPrivate bool
	proxy        engine.ProxyChoice
	messageLimit int
}

type pooled struct {
	key     poolKey
	conn    *connection
	use     *engine.ProxyUse
	holders int
	epoch   int
	dropped bool
	idle    *time.Timer
}

type connectionPool struct {
	mu      sync.Mutex
	entries *lru.Cache[poolKey, *pooled]
}

var connections = newConnectionPool()

func newConnectionPool() *connectionPool {
	return &connectionPool{entries: lru.New[poolKey, *pooled](maxPooledConnections, (*pooled).drop)}
}

func (e *pooled) drop() {
	e.dropped = true
	if e.holders == 0 {
		e.conn.Close()
	}
}

func (e *pooled) usable() bool {
	state := e.conn.GetState()
	return state != connectivity.Shutdown && state != connectivity.TransientFailure
}

func poolKeyFor(target endpoint, options engine.Options, profile engine.Profile, use *engine.ProxyUse, policy engine.Policy) (poolKey, bool) {
	if options.RPCTransport != engine.TransportGRPC || profile.Active() || policy.Permit != nil {
		return poolKey{}, false
	}
	key := poolKey{network: policy.Network, authority: target.authority, secure: target.secure, blockPrivate: policy.BlockPrivate, proxy: use.Choice(), messageLimit: messageLimit(policy)}
	if target.secure {
		host, _, _ := net.SplitHostPort(target.authority)
		key.tls = policy.TLSKey(host, options.InsecureTLS)
	}
	return key, true
}

type lease struct {
	conn    *connection
	use     *engine.ProxyUse
	key     *poolKey
	release func()
}

func lend(target endpoint, options engine.Options, profile engine.Profile, use *engine.ProxyUse, policy engine.Policy) (lease, error) {
	open := func() (*connection, error) { return dial(target, options, profile, use, policy) }
	key, poolable := poolKeyFor(target, options, profile, use, policy)
	if poolable {
		return connections.acquire(key, open, use)
	}
	conn, err := open()
	if err != nil {
		return lease{}, err
	}
	return lease{conn: conn, use: use, release: func() { conn.Close() }}, nil
}

func (p *connectionPool) acquire(key poolKey, open func() (*connection, error), use *engine.ProxyUse) (lease, error) {
	p.mu.Lock()
	defer p.mu.Unlock()

	if entry, found := p.entries.Get(key); found {
		if entry.usable() {
			entry.holders++
			entry.epoch++
			return lease{conn: entry.conn, use: entry.use, key: &key, release: p.releaser(entry)}, nil
		}
		p.entries.Delete(key)
		entry.drop()
	}
	conn, err := open()
	if err != nil {
		return lease{}, err
	}
	entry := &pooled{key: key, conn: conn, use: use, holders: 1}
	p.entries.Put(key, entry)
	return lease{conn: conn, use: use, key: &key, release: p.releaser(entry)}, nil
}

func (p *connectionPool) releaser(entry *pooled) func() {
	var once sync.Once
	return func() { once.Do(func() { p.release(entry) }) }
}

func (p *connectionPool) release(entry *pooled) {
	p.mu.Lock()
	defer p.mu.Unlock()

	entry.holders--
	if entry.holders > 0 {
		return
	}
	if entry.dropped {
		entry.conn.Close()
		return
	}
	epoch := entry.epoch
	if entry.idle != nil {
		entry.idle.Stop()
	}
	entry.idle = time.AfterFunc(pooledConnectionIdle, func() { p.expire(entry, epoch) })
}

func (p *connectionPool) expire(entry *pooled, epoch int) {
	p.mu.Lock()
	defer p.mu.Unlock()

	if entry.holders > 0 || entry.dropped || entry.epoch != epoch {
		return
	}
	entry.dropped = true
	entry.conn.Close()
	p.entries.Delete(entry.key)
}
