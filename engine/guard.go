package engine

import (
	"context"
	"errors"
	"net"
	"net/netip"
	"strings"
	"syscall"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
)

var (
	errBlockedAddress   = locales.Errorf(locales.EngineBlockedAddress, nil)
	errHostNotPermitted = locales.Errorf(locales.EngineBlockedHost, nil)
)

var blockedNetworks = mustParseCIDRs(
	"0.0.0.0/8",
	"100.64.0.0/10",
	"192.0.0.0/24",
	"192.0.2.0/24",
	"192.88.99.0/24",
	"198.18.0.0/15",
	"198.51.100.0/24",
	"203.0.113.0/24",
	"240.0.0.0/4",
	"::/96",
	"::ffff:0:0:0/96",
	"64:ff9b::/96",
	"64:ff9b:1::/48",
	"2001::/32",
	"2001:db8::/32",
	"2001:10::/28",
	"2001:20::/28",
	"2002::/16",
	"100::/64",
	"3fff::/20",
	"5f00::/16",
	"fec0::/10",
)

var dialer = &net.Dialer{Timeout: 15 * time.Second, KeepAlive: 30 * time.Second}

func mustParseCIDRs(cidrs ...string) []*net.IPNet {
	networks := make([]*net.IPNet, 0, len(cidrs))
	for _, cidr := range cidrs {
		_, network, err := net.ParseCIDR(cidr)
		if err != nil {
			panic(err)
		}
		networks = append(networks, network)
	}
	return networks
}

func isBlockedIP(ip net.IP) bool {
	if !ip.IsGlobalUnicast() || ip.IsPrivate() {
		return true
	}
	for _, network := range blockedNetworks {
		if network.Contains(ip) {
			return true
		}
	}
	return false
}

func BlockedMessage(err error) *locales.Message {
	if !IsBlockedAddress(err) {
		return nil
	}
	return locales.Find(err)
}

func (r Response) blockedMessage() *locales.Message {
	if r.Error != ErrorBlocked {
		return nil
	}
	return r.Localized
}

func PrivateAddresses(ctx context.Context, host string) (private, total int) {
	addresses, err := net.DefaultResolver.LookupNetIP(ctx, "ip", strings.Trim(host, "[]"))
	if err != nil {
		return 0, 0
	}
	for _, address := range addresses {
		total++
		if isBlockedIP(net.IP(address.Unmap().AsSlice())) {
			private++
		}
	}
	return private, total
}

func IsBlockedAddress(err error) bool {
	return errors.Is(err, errBlockedAddress) || errors.Is(err, errHostNotPermitted)
}

func guardedDial(ctx context.Context, network, address string) (net.Conn, error) {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	guarded := *dialer
	guarded.ControlContext = func(_ context.Context, _, connecting string, _ syscall.RawConn) error {
		return refuseBlocked(host, connecting)
	}
	conn, err := guarded.DialContext(ctx, network, address)
	var operation *net.OpError
	if errors.As(err, &operation) && errors.Is(operation.Err, errBlockedAddress) {
		return nil, operation.Err
	}
	return conn, err
}

func refuseBlocked(host, connecting string) error {
	target, err := netip.ParseAddrPort(connecting)
	if err != nil {
		return err
	}
	address := target.Addr().Unmap()
	if isBlockedIP(net.IP(address.AsSlice())) {
		return locales.Caused(locales.EngineBlockedAddressResolved, locales.Params{"host": host, "address": address.String()}, errBlockedAddress)
	}
	return nil
}
