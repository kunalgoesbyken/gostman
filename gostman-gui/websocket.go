package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"sync"
	"time"

	"github.com/google/uuid"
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

type WSMessageEvent struct {
	ConnectionId string `json:"connectionId"`
	Data         string `json:"data"`
	Binary       bool   `json:"binary"`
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
	writeMutex sync.Mutex
	closeOnce  sync.Once
}

type webSocketPipe struct {
	conn *websocket.Conn
}

func (p webSocketPipe) read() (int, []byte, error) { return p.conn.ReadMessage() }
func (p webSocketPipe) close()                     { p.conn.Close() }

func (p webSocketPipe) write(kind int, data []byte) error {
	p.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
	return p.conn.WriteMessage(kind, data)
}

func (p webSocketPipe) farewell() {
	message := websocket.FormatCloseMessage(websocket.CloseNormalClosure, "")
	p.conn.WriteControl(websocket.CloseMessage, message, time.Now().Add(wsFarewellWait))
}

func (p webSocketPipe) endedNormally(err error) bool {
	return websocket.IsCloseError(err, websocket.CloseNormalClosure, websocket.CloseGoingAway)
}

var (
	wsMutex       sync.Mutex
	wsConnections = map[string]*wsConn{}
)

func (a *App) WSConnect(urlStr, headersJSON string, route engine.SocketRoute) (WSOpened, error) {
	header, err := parseWSHeaders(headersJSON)
	if err != nil {
		return WSOpened{}, err
	}
	use, err := a.policy().ProxyUseFor(route.Options, route.Inherited, route.Variables)
	if err != nil {
		return WSOpened{}, err
	}

	id := uuid.NewString()
	a.emitWSState(id, "connecting", urlStr)

	pipe, detail, err := a.dialPipe(urlStr, header, use)
	if err != nil {
		a.emitWSState(id, "error", detail)
		return WSOpened{}, viaProxy(err, use)
	}

	c := &wsConn{pipe: pipe}
	wsMutex.Lock()
	wsConnections[id] = c
	wsMutex.Unlock()

	a.emitWSState(id, "open", urlStr)
	go a.readLoop(id, c)

	return WSOpened{ConnectionId: id, Proxy: use.Decision()}, nil
}

func viaProxy(err error, use *engine.ProxyUse) error {
	if decision := use.Decision(); decision != nil && decision.Via != "" {
		return fmt.Errorf("%w (%s)", err, decision.Text)
	}
	return err
}

func (a *App) dialPipe(address string, header http.Header, use *engine.ProxyUse) (socketPipe, string, error) {
	if target, err := url.Parse(address); err == nil && engine.IsSocketScheme(target.Scheme) {
		pipe, err := a.dialTCP(target, use)
		if err != nil {
			return nil, viaProxy(err, use).Error(), err
		}
		return pipe, "", nil
	}
	conn, resp, err := a.socketDialer(address, use).DialContext(a.context(), address, header)
	if err != nil {
		detail := viaProxy(err, use).Error()
		if resp != nil {
			resp.Body.Close()
			detail = fmt.Sprintf("%s (HTTP %s)", detail, resp.Status)
		}
		return nil, detail, fmt.Errorf("websocket dial failed: %w", err)
	}
	conn.SetReadLimit(wsMaxMessage)
	return webSocketPipe{conn}, "", nil
}

func (a *App) socketDialer(address string, use *engine.ProxyUse) *websocket.Dialer {
	target, err := url.Parse(address)
	if err != nil {
		return websocket.DefaultDialer
	}
	policy := a.policy()
	return &websocket.Dialer{
		NetDialContext:   policy.DialerFor(target.Scheme == "wss", engine.Profile{}, use),
		TLSClientConfig:  policy.TLSConfig(target.Hostname(), false),
		HandshakeTimeout: websocket.DefaultDialer.HandshakeTimeout,
	}
}

func (a *App) WSSend(id, message string) error {
	return writeWS(id, websocket.TextMessage, []byte(message))
}

func (a *App) WSSendBinary(id, encoded string) error {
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

func (a *App) WSClose(id string) error {
	c := takeWSConn(id)
	if c == nil {
		return nil
	}
	a.shutdown(id, c, "closed by client")
	return nil
}

func (a *App) readLoop(id string, c *wsConn) {
	for {
		kind, data, err := c.pipe.read()
		if err != nil {
			takeWSConn(id)
			if !c.pipe.endedNormally(err) {
				a.emitWSState(id, "error", err.Error())
			}
			a.shutdown(id, c, "connection closed by peer")
			return
		}
		wailsruntime.EventsEmit(a.context(), wsMessageEventName, frameEvent(id, kind, data))
	}
}

func frameEvent(id string, kind int, data []byte) WSMessageEvent {
	if kind == websocket.BinaryMessage {
		return WSMessageEvent{ConnectionId: id, Data: base64.StdEncoding.EncodeToString(data), Binary: true}
	}
	return WSMessageEvent{ConnectionId: id, Data: string(data)}
}

func (a *App) shutdown(id string, c *wsConn, detail string) {
	c.closeOnce.Do(func() {
		c.pipe.farewell()
		c.pipe.close()
		a.emitWSState(id, "closed", detail)
	})
}

func (a *App) emitWSState(id, state, detail string) {
	wailsruntime.EventsEmit(a.context(), wsStateEventName, WSStateEvent{ConnectionId: id, State: state, Detail: detail})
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
