package engine

import (
	"context"
	"crypto/tls"
	"net"
	"net/http"
	"net/http/httptrace"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	bytesPerKbps    = 125
	paceDivisor     = 10
	readChunkBytes  = 32 << 10
	queuedChunks    = 16
	kindDropRefused = "refused"
	kindDropReset   = "reset"
)

type dialContext func(ctx context.Context, network, address string) (net.Conn, error)

type simulationKey struct{}

type Simulated struct {
	Preset    string  `json:"preset"`
	LatencyMs int     `json:"latencyMs"`
	DownKbps  int     `json:"downKbps"`
	UpKbps    int     `json:"upKbps"`
	DropRate  int     `json:"dropRate"`
	Offline   bool    `json:"offline,omitempty"`
	AddedMs   float64 `json:"addedMs"`
	Dropped   string  `json:"dropped,omitempty"`
	Seed      uint64  `json:"seed,omitempty"`
}

type simulation struct {
	profile Profile
	mu      sync.Mutex
	added   time.Duration
	dropped string
	seed    uint64
}

func newSimulation(profile Profile) *simulation {
	if !profile.Active() {
		return nil
	}
	return &simulation{profile: profile}
}

func simulationFrom(ctx context.Context) *simulation {
	found, _ := ctx.Value(simulationKey{}).(*simulation)
	return found
}

func (s *simulation) credit(waited time.Duration) {
	if s == nil || waited <= 0 {
		return
	}
	s.mu.Lock()
	s.added += waited
	s.mu.Unlock()
}

func (s *simulation) drop(kind string) {
	s.mu.Lock()
	s.dropped = kind
	s.mu.Unlock()
}

func (s *simulation) seeded(seed uint64) {
	s.mu.Lock()
	s.seed = seed
	s.mu.Unlock()
}

func (s *simulation) report() *Simulated {
	if s == nil {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.profile
	return &Simulated{Preset: p.Preset, LatencyMs: p.LatencyMs, DownKbps: p.DownKbps, UpKbps: p.UpKbps, DropRate: p.DropRate, Offline: p.Offline, AddedMs: milliseconds(s.added), Dropped: s.dropped, Seed: s.seed}
}

type lane struct {
	mu             sync.Mutex
	free           time.Time
	bytesPerSecond int64
}

func newLane(kbps int) *lane {
	if kbps <= 0 {
		return nil
	}
	return &lane{bytesPerSecond: int64(kbps) * bytesPerKbps}
}

func (l *lane) pace() int {
	return int(max(1, l.bytesPerSecond/paceDivisor))
}

func (l *lane) schedule(count int) time.Time {
	l.mu.Lock()
	defer l.mu.Unlock()
	start := time.Now()
	if l.free.After(start) {
		start = l.free
	}
	l.free = start.Add(time.Duration(int64(count) * int64(time.Second) / l.bytesPerSecond))
	return l.free
}

type shaper struct {
	profile Profile
	down    *lane
	up      *lane
}

func newShaper(profile Profile) *shaper {
	return &shaper{profile: profile, down: newLane(profile.DownKbps), up: newLane(profile.UpKbps)}
}

func (s *shaper) latency() time.Duration {
	return time.Duration(s.profile.LatencyMs) * time.Millisecond
}

func (n *Network) shaperFor(profile Profile) *shaper {
	n.shapersMu.Lock()
	defer n.shapersMu.Unlock()
	if n.shapers == nil {
		n.shapers = map[Profile]*shaper{}
	}
	if found, ok := n.shapers[profile]; ok {
		return found
	}
	made := newShaper(profile)
	n.shapers[profile] = made
	return made
}

func waitFor(ctx context.Context, wait time.Duration) error {
	if wait <= 0 {
		return nil
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-timer.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (n *Network) needsLookup(host, port string) bool {
	if net.ParseIP(host) != nil {
		return false
	}
	_, forced := n.override(host, port)
	return !forced
}

func (n *Network) shapedDial(inner dialContext, shaped *shaper) dialContext {
	latency := shaped.latency()
	return func(ctx context.Context, network, address string) (net.Conn, error) {
		current := simulationFrom(ctx)
		trace := httptrace.ContextClientTrace(ctx)
		if host, port, err := net.SplitHostPort(address); err == nil && latency > 0 && n.needsLookup(host, port) {
			if trace != nil && trace.DNSStart != nil {
				trace.DNSStart(httptrace.DNSStartInfo{Host: host})
			}
			if err := n.pay(ctx, current, latency); err != nil {
				return nil, err
			}
		}
		conn, err := inner(ctx, network, address)
		if err != nil {
			return nil, err
		}
		if latency > 0 {
			if err := n.pay(ctx, current, latency); err != nil {
				conn.Close()
				return nil, err
			}
			if trace != nil && trace.ConnectDone != nil {
				trace.ConnectDone(network, address, nil)
			}
		}
		return newShapedConn(conn, shaped, current), nil
	}
}

func (n *Network) pay(ctx context.Context, current *simulation, wait time.Duration) error {
	began := time.Now()
	err := waitFor(ctx, wait)
	current.credit(time.Since(began))
	return err
}

type delivery struct {
	data    []byte
	release time.Time
	err     error
}

type deadline struct {
	mu      sync.Mutex
	at      time.Time
	changed chan struct{}
}

func newDeadline() *deadline {
	return &deadline{changed: make(chan struct{})}
}

func (d *deadline) set(at time.Time) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.at = at
	close(d.changed)
	d.changed = make(chan struct{})
}

func (d *deadline) current() (time.Time, <-chan struct{}) {
	d.mu.Lock()
	defer d.mu.Unlock()
	return d.at, d.changed
}

func waitUntil[T any](limit *deadline, closed <-chan struct{}, ready <-chan T) (T, error) {
	var none T
	for {
		at, changed := limit.current()
		var expiry <-chan time.Time
		var timer *time.Timer
		if !at.IsZero() {
			if !time.Now().Before(at) {
				return none, os.ErrDeadlineExceeded
			}
			timer = time.NewTimer(time.Until(at))
			expiry = timer.C
		}
		select {
		case value := <-ready:
			stopTimer(timer)
			return value, nil
		case <-expiry:
			return none, os.ErrDeadlineExceeded
		case <-changed:
			stopTimer(timer)
		case <-closed:
			stopTimer(timer)
			return none, net.ErrClosed
		}
	}
}

func stopTimer(timer *time.Timer) {
	if timer != nil {
		timer.Stop()
	}
}

type shapedConn struct {
	net.Conn
	shaped *shaper
	queue  chan delivery
	closed chan struct{}
	once   sync.Once

	readMu     sync.Mutex
	held       *delivery
	pending    []byte
	failure    error
	readLimit  *deadline
	writeLimit *deadline
	current    atomic.Pointer[simulation]
}

func newShapedConn(inner net.Conn, shaped *shaper, current *simulation) *shapedConn {
	conn := &shapedConn{
		Conn:       inner,
		shaped:     shaped,
		queue:      make(chan delivery, queuedChunks),
		closed:     make(chan struct{}),
		readLimit:  newDeadline(),
		writeLimit: newDeadline(),
	}
	conn.current.Store(current)
	go conn.pump()
	return conn
}

func (c *shapedConn) chunkSize() int {
	if c.shaped.down == nil {
		return readChunkBytes
	}
	return min(readChunkBytes, c.shaped.down.pace())
}

func (c *shapedConn) release(count int) time.Time {
	arrival := time.Now()
	if c.shaped.down != nil {
		arrival = c.shaped.down.schedule(count)
	}
	return arrival.Add(c.shaped.latency())
}

func (c *shapedConn) pump() {
	for {
		buffer := make([]byte, c.chunkSize())
		count, err := c.Conn.Read(buffer)
		if count > 0 && !c.enqueue(delivery{data: buffer[:count], release: c.release(count)}) {
			return
		}
		if err != nil {
			c.enqueue(delivery{err: err, release: time.Now().Add(c.shaped.latency())})
			return
		}
	}
}

func (c *shapedConn) enqueue(item delivery) bool {
	select {
	case c.queue <- item:
		return true
	case <-c.closed:
		return false
	}
}

func (c *shapedConn) Read(buffer []byte) (int, error) {
	c.readMu.Lock()
	defer c.readMu.Unlock()
	if len(c.pending) == 0 {
		if c.failure != nil {
			return 0, c.failure
		}
		if err := c.advance(); err != nil {
			return 0, err
		}
	}
	count := copy(buffer, c.pending)
	c.pending = c.pending[count:]
	return count, nil
}

func (c *shapedConn) advance() error {
	if c.held == nil {
		item, err := waitUntil(c.readLimit, c.closed, c.queue)
		if err != nil {
			return err
		}
		c.held = &item
	}
	began := time.Now()
	release := time.NewTimer(time.Until(c.held.release))
	defer release.Stop()
	if _, err := waitUntil(c.readLimit, c.closed, release.C); err != nil {
		return err
	}
	c.current.Load().credit(time.Since(began))
	item := *c.held
	c.held = nil
	if item.err != nil {
		c.failure = item.err
		return item.err
	}
	c.pending = item.data
	return nil
}

func (c *shapedConn) Write(buffer []byte) (int, error) {
	up := c.shaped.up
	if up == nil {
		return c.Conn.Write(buffer)
	}
	written := 0
	for written < len(buffer) {
		chunk := buffer[written:min(len(buffer), written+up.pace())]
		began := time.Now()
		release := time.NewTimer(time.Until(up.schedule(len(chunk))))
		_, err := waitUntil(c.writeLimit, c.closed, release.C)
		release.Stop()
		if err != nil {
			return written, err
		}
		c.current.Load().credit(time.Since(began))
		count, err := c.Conn.Write(chunk)
		written += count
		if err != nil {
			return written, err
		}
	}
	return written, nil
}

func (c *shapedConn) Close() error {
	c.once.Do(func() { close(c.closed) })
	return c.Conn.Close()
}

func (c *shapedConn) SetDeadline(at time.Time) error {
	c.readLimit.set(at)
	return c.SetWriteDeadline(at)
}

func (c *shapedConn) SetReadDeadline(at time.Time) error {
	c.readLimit.set(at)
	return nil
}

func (c *shapedConn) SetWriteDeadline(at time.Time) error {
	c.writeLimit.set(at)
	return c.Conn.SetWriteDeadline(at)
}

func shapedBehind(conn net.Conn) *shapedConn {
	for {
		switch found := conn.(type) {
		case *shapedConn:
			return found
		case *tls.Conn:
			conn = found.NetConn()
		default:
			return nil
		}
	}
}

func attachTo(current *simulation) *httptrace.ClientTrace {
	return &httptrace.ClientTrace{
		GotConn: func(info httptrace.GotConnInfo) {
			if conn := shapedBehind(info.Conn); conn != nil {
				conn.current.Store(current)
			}
		},
	}
}

const (
	kindOffline = "offline"
)

type simulatedError struct {
	kind    string
	profile Profile
}

func (e *simulatedError) message() locales.Message {
	switch e.kind {
	case kindOffline:
		return locales.New(locales.EngineConditionsOffline, nil)
	case kindDropRefused:
		return locales.New(locales.EngineConditionsDropped, locales.Params{"rate": e.profile.DropRate})
	}
	return locales.New(locales.EngineConditionsReset, locales.Params{"rate": e.profile.DropRate})
}

func (e *simulatedError) Error() string {
	return e.message().String()
}

func (n *Network) shapedFor(inner dialContext, profile Profile) dialContext {
	shaped := n.shaperFor(profile)
	if !shaped.shapes() {
		return inner
	}
	return n.shapedDial(inner, shaped)
}

func (s *shaper) shapes() bool {
	return s.profile.LatencyMs > 0 || s.down != nil || s.up != nil
}

func (r route) fate() (*simulatedError, error) {
	if !r.profile.Active() {
		return nil, nil
	}
	if r.profile.Offline {
		return nil, &simulatedError{kind: kindOffline, profile: r.profile}
	}
	chance := r.chance
	if chance == nil {
		chance = defaultChance
	}
	if r.profile.DropRate > 0 {
		r.simulation.seeded(chance.seed)
	}
	if !chance.roll(r.profile.DropRate) {
		return nil, nil
	}
	if chance.flip() {
		r.simulation.drop(kindDropRefused)
		return nil, &simulatedError{kind: kindDropRefused, profile: r.profile}
	}
	r.simulation.drop(kindDropReset)
	return &simulatedError{kind: kindDropReset, profile: r.profile}, nil
}

func (r route) attached(request *http.Request) *http.Request {
	if r.simulation == nil {
		return request
	}
	ctx := context.WithValue(request.Context(), simulationKey{}, r.simulation)
	return request.WithContext(httptrace.WithClientTrace(ctx, attachTo(r.simulation)))
}

func (p Policy) simulatedRoute(options Options, profile Profile, current *simulation, use *ProxyUse) route {
	made := p.route(options)
	made.profile, made.simulation, made.chance, made.proxy = profile, current, p.Chance, use
	return made
}

type failingRoute struct {
	err error
}

func (f failingRoute) RoundTrip(*http.Request) (*http.Response, error) {
	return nil, f.err
}

func (p Policy) TransportFor(options Options, layers []Layer, use *ProxyUse) http.RoundTripper {
	profile, err := ProfileFor(options.Conditions, layers)
	if err != nil {
		return failingRoute{err}
	}
	return p.simulatedRoute(Options{InsecureTLS: options.InsecureTLS}, profile, newSimulation(profile), use)
}

func (p Policy) dialFate(profile Profile) error {
	if profile.Offline {
		return &simulatedError{kind: kindOffline, profile: profile}
	}
	chance := p.Chance
	if chance == nil {
		chance = defaultChance
	}
	if chance.roll(profile.DropRate) {
		return &simulatedError{kind: kindDropRefused, profile: profile}
	}
	return nil
}
