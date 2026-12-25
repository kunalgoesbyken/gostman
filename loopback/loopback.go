package loopback

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	ReadHeaderTimeout = 10 * time.Second
	IdleTimeout       = 60 * time.Second
	StopGrace         = 2 * time.Second

	LocalName   = "localhost"
	bindAddress = "127.0.0.1"
	highestPort = 65535
	devSuffix   = ".localhost"
)

func CheckPort(port int) error {
	if port < 0 || port > highestPort {
		return fmt.Errorf("port %d is not valid, choose 0 for any free port or one between 1 and %d", port, highestPort)
	}
	return nil
}

func Listen(port int) (net.Listener, error) {
	listener, err := net.Listen("tcp4", net.JoinHostPort(bindAddress, strconv.Itoa(port)))
	if err != nil {
		return nil, fmt.Errorf("port %d on %s could not be opened, another program may be using it: %w", port, bindAddress, err)
	}
	return listener, nil
}

func Stop(server *http.Server, grace time.Duration) error {
	deadline, release := context.WithTimeout(context.Background(), grace)
	defer release()
	if err := server.Shutdown(deadline); err != nil {
		return server.Close()
	}
	return nil
}

func IsHost(hostport string) bool {
	if name, _, err := net.SplitHostPort(hostport); err == nil {
		return IsName(name)
	}
	return IsName(hostport)
}

func IsDevName(host string) bool {
	return IsName(host) || strings.HasSuffix(strings.ToLower(host), devSuffix)
}

func IsName(host string) bool {
	if strings.EqualFold(host, LocalName) {
		return true
	}
	address := net.ParseIP(host)
	return address != nil && address.IsLoopback()
}
