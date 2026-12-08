package importer

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

func (c *collector) withoutProxy(proxy *engine.Proxy, name string) {
	if proxy.Set() {
		c.flag(locales.ImporterProxy, name)
		*proxy = engine.Proxy{}
	}
}
