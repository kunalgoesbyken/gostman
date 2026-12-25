package live

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"sync"
	"sync/atomic"
	"time"

	"github.com/gorilla/websocket"
	"github.com/kunalgoesbyken/gostman/engine"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	wsStateEventName   = "ws:state"
	wsMessageEventName = "ws:message"

	wsWriteWait    = 10 * time.Second
	wsFarewellWait = 3 * time.Second
	wsMaxMessage   = 32 << 20
	wsPingEvery    = 30 * time.Second
	wsReadDeadline = 60 * time.Second
)

type WSStateEvent struct {
	ConnectionId string `json:"connectionId"`
	State        string `json:"state"`
	Detail       string `json:"detail"`
}

type WSOpened struct {
	ConnectionId string                `json:"connectionId"`
	Proxy        *engine.ProxyDecision `json:"proxy,omitempty"`
}

type WSFrame struct {
	Data   string `json:"data"`
	Binary bool   `json:"binary"`
}

type WSMessageEvent struct {
	ConnectionId string    `json:"connectionId"`
	Frames       []WSFrame `json:"frames"`
	Dropped      int       `json:"dropped,omitempty"`
}

type socketPipe interface {
	read() (kind int, data []byte, err error)
	write(kind int, data []byte) error
	farewell()
	close()
	endedNormally(err error) bool
}

type wsConn struct {
	pipe       socketPipe
	feed       *frameFeed
	writeMutex sync.Mutex
	closeOnce  sync.Once
	closing    atomic.Bool
}

type webSocketPipe struct {
	conn     *websocket.Conn
	deadline time.Duration
	done     chan struct{}
	stopOnce sync.Once
}

func newWebSocketPipe(conn *websocket.Conn, pingEvery, deadline time.Duration) *webSocketPipe {
	p := &webSocketPipe{conn: conn, deadline: deadline, done: make(chan struct{})}
	p.extendDeadline()
	conn.SetPongHandler(func(string) error {
		p.extendDeadline()
		return nil
	})
	go p.ping(pingEvery)
	return p
}

func (p *webSocketPipe) extendDeadline() {
	p.conn.SetReadDeadline(time.Now().Add(p.deadline))
}

func (p *webSocketPipe) ping(every time.Duration) {
	ticker := time.NewTicker(every)
	defer ticker.Stop()
	for {
		select {
		case <-p.done:
			return
		case <-ticker.C:
			if p.conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(wsWriteWait)) != nil {
				return
			}
		}
	}
}

func (p *webSocketPipe) read() (int, []byte, error) {
	kind, data, err := p.conn.ReadMessage()
	if err == nil {
		p.extendDeadline()
	}
	return kind, data, err
}

func (p *webSocketPipe) close() {
	p.stopOnce.Do(func() { close(p.done) })
	p.conn.Close()
}

func (p *webSocketPipe) write(kind int, data []byte) error {
	p.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
	return p.conn.WriteMessage(kind, data)
}

func (p *webSocketPipe) farewell() {
	message := websocket.FormatCloseMessage(websocket.CloseNormalClosure, "")
	p.conn.WriteControl(websocket.CloseMessage, message, time.Now().Add(wsFarewellWait))
}

func (p *webSocketPipe) endedNormally(err error) bool {
	return websocket.IsCloseError(err, websocket.CloseNormalClosure, websocket.CloseGoingAway, websocket.CloseNoStatusReceived)
}

var (
	wsMutex       sync.Mutex
	wsConnections = map[string]*wsConn{}
	wsEpoch       uint64
)

func (s *Sockets) WSConnect(id, urlStr, headersJSON string, route engine.SocketRoute) (WSOpened, error) {
	if id == "" || lookupWSConn(id) != nil {
		return WSOpened{}, fmt.Errorf("websocket id %q is empty or already in use", id)
	}
	header, err := parseWSHeaders(headersJSON)
	if err != nil {
		return WSOpened{}, err
	}
	use, err := s.net.Policy().ProxyUseFor(route.Options, route.Inherited, route.Variables)
	if err != nil {
		return WSOpened{}, err
	}

	ctx, release := s.core.Tracked(id, 0)
	defer release()
	epoch := currentWSEpoch()
	s.emitWSState(id, "connecting", urlStr)

	pipe, detail, err := s.dialPipe(ctx, urlStr, header, use)
	if err != nil {
		s.emitWSState(id, "error", detail)
		return WSOpened{}, viaProxy(err, use)
	}

	c := &wsConn{pipe: pipe, feed: newFrameFeed(s.core.Context(), id, wsPendingLimit)}
	if !registerWSConn(id, c, epoch) {
		pipe.close()
		return WSOpened{}, errPageReloaded
	}

	s.emitWSState(id, "open", urlStr)
	go s.readLoop(id, c)

	return WSOpened{ConnectionId: id, Proxy: use.Decision()}, nil
}

var errPageReloaded = errors.New("the page was reloaded while connecting")

func viaProxy(err error, use *engine.ProxyUse) error {
	if decision := use.Decision(); decision != nil && decision.Via != "" {
		return fmt.Errorf("%w (%s)", err, decision.Text)
	}
	return err
}

func (s *Sockets) dialPipe(ctx context.Context, address string, header http.Header, use *engine.ProxyUse) (socketPipe, string, error) {
	if target, err := url.Parse(address); err == nil && engine.IsSocketScheme(target.Scheme) {
		pipe, err := s.dialTCP(ctx, target, use)
		if err != nil {
			return nil, viaProxy(err, use).Error(), err
		}
		return pipe, "", nil
	}
	var unwatch func() bool
	conn, resp, err := s.socketDialer(ctx, address, use, &unwatch).DialContext(ctx, address, header)
	if unwatch != nil {
		unwatch()
	}
	if err != nil {
		detail := viaProxy(err, use).Error()
		if resp != nil {
			resp.Body.Close()
			detail = fmt.Sprintf("%s (HTTP %s)", detail, resp.Status)
		}
		return nil, detail, fmt.Errorf("websocket dial failed: %w", err)
	}
	conn.SetReadLimit(wsMaxMessage)
	return newWebSocketPipe(conn, wsPingEvery, wsReadDeadline), "", nil
}

func (s *Sockets) socketDialer(ctx context.Context, address string, use *engine.ProxyUse, unwatch *func() bool) *websocket.Dialer {
	target, err := url.Parse(address)
	if err != nil {
		return websocket.DefaultDialer
	}
	policy := s.net.Policy()
	return &websocket.Dialer{
		NetDialContext:   closeOnCancel(ctx, policy.DialerFor(target.Scheme == "wss", engine.Profile{}, use), unwatch),
		TLSClientConfig:  policy.TLSConfig(target.Hostname(), false),
		HandshakeTimeout: websocket.DefaultDialer.HandshakeTimeout,
	}
}

func closeOnCancel(ctx context.Context, dial func(context.Context, string, string) (net.Conn, error), unwatch *func() bool) func(context.Context, string, string) (net.Conn, error) {
	return func(dialCtx context.Context, network, address string) (net.Conn, error) {
		conn, err := dial(dialCtx, network, address)
		if err == nil {
			*unwatch = context.AfterFunc(ctx, func() { conn.Close() })
		}
		return conn, err
	}
}

func (s *Sockets) WSSend(id, message string) error {
	return writeWS(id, websocket.TextMessage, []byte(message))
}

func (s *Sockets) WSSendBinary(id, encoded string) error {
	data, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return fmt.Errorf("the binary message is not valid base64: %w", err)
	}
	return writeWS(id, websocket.BinaryMessage, data)
}

func writeWS(id string, kind int, data []byte) error {
	c := lookupWSConn(id)
	if c == nil {
		return fmt.Errorf("websocket %s is not connected", id)
	}

	c.writeMutex.Lock()
	defer c.writeMutex.Unlock()
	return c.pipe.write(kind, data)
}

func (s *Sockets) WSClose(id string) error {
	c := takeWSConn(id)
	if c == nil {
		return nil
	}
	s.shutdown(id, c, "closed by client")
	return nil
}

func (s *Sockets) readLoop(id string, c *wsConn) {
	for {
		kind, data, err := c.pipe.read()
		if err != nil {
			takeWSConn(id)
			c.feed.flush()
			if !c.closing.Load() && !c.pipe.endedNormally(err) {
				s.emitWSState(id, "error", err.Error())
			}
			s.shutdown(id, c, "connection closed by peer")
			return
		}
		c.feed.add(frameOf(kind, data))
	}
}

func frameOf(kind int, data []byte) WSFrame {
	if kind == websocket.BinaryMessage {
		return WSFrame{Data: base64.StdEncoding.EncodeToString(data), Binary: true}
	}
	return WSFrame{Data: string(data)}
}

func (s *Sockets) shutdown(id string, c *wsConn, detail string) {
	c.closeOnce.Do(func() {
		c.closing.Store(true)
		c.feed.flush()
		c.pipe.farewell()
		c.pipe.close()
		s.emitWSState(id, "closed", detail)
	})
}

func (s *Sockets) emitWSState(id, state, detail string) {
	wailsruntime.EventsEmit(s.core.Context(), wsStateEventName, WSStateEvent{ConnectionId: id, State: state, Detail: detail})
}

func (s *Sockets) closeSockets() {
	wsMutex.Lock()
	wsEpoch++
	open := wsConnections
	wsConnections = map[string]*wsConn{}
	wsMutex.Unlock()

	var closing sync.WaitGroup
	for id, c := range open {
		closing.Go(func() { s.shutdown(id, c, "closed by client") })
	}
	closing.Wait()
}

func currentWSEpoch() uint64 {
	wsMutex.Lock()
	defer wsMutex.Unlock()
	return wsEpoch
}

func registerWSConn(id string, c *wsConn, epoch uint64) bool {
	wsMutex.Lock()
	defer wsMutex.Unlock()
	if wsEpoch != epoch {
		return false
	}
	wsConnections[id] = c
	return true
}

func lookupWSConn(id string) *wsConn {
	wsMutex.Lock()
	defer wsMutex.Unlock()
	return wsConnections[id]
}

func takeWSConn(id string) *wsConn {
	wsMutex.Lock()
	defer wsMutex.Unlock()
	c, ok := wsConnections[id]
	if !ok {
		return nil
	}
	delete(wsConnections, id)
	return c
}

func parseWSHeaders(headersJSON string) (http.Header, error) {
	if headersJSON == "" {
		return nil, nil
	}
	var raw map[string]string
	if err := json.Unmarshal([]byte(headersJSON), &raw); err != nil {
		return nil, fmt.Errorf("invalid headers JSON: %w", err)
	}
	header := http.Header{}
	for name, value := range raw {
		if name != "" && value != "" {
			header.Set(name, value)
		}
	}
	return header, nil
}
