package live

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"time"

	"github.com/gorilla/websocket"
	"github.com/kunalgoesbyken/gostman/engine"
)

const tcpReadChunk = 32 << 10

type tcpPipe struct {
	conn   net.Conn
	buffer []byte
}

func (s *Sockets) dialTCP(ctx context.Context, target *url.URL, use *engine.ProxyUse) (socketPipe, error) {
	ctx, cancel := context.WithTimeout(ctx, websocket.DefaultDialer.HandshakeTimeout)
	defer cancel()
	conn, err := s.net.SendPolicy().DialSocket(ctx, use, target.String())
	if err != nil {
		return nil, fmt.Errorf("could not connect: %w", err)
	}
	return &tcpPipe{conn: conn, buffer: make([]byte, tcpReadChunk)}, nil
}

func (p *tcpPipe) read() (int, []byte, error) {
	count, err := p.conn.Read(p.buffer)
	if count > 0 {
		return websocket.BinaryMessage, p.buffer[:count], nil
	}
	return 0, nil, err
}

func (p *tcpPipe) write(_ int, data []byte) error {
	p.conn.SetWriteDeadline(time.Now().Add(wsWriteWait))
	_, err := p.conn.Write(data)
	return err
}

func (p *tcpPipe) farewell() {}

func (p *tcpPipe) close() {
	p.conn.Close()
}

func (p *tcpPipe) endedNormally(err error) bool {
	return errors.Is(err, io.EOF) || errors.Is(err, net.ErrClosed)
}
