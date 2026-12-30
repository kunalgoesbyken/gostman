package workspace

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"go.yaml.in/yaml/v3"
)

var proxyKeys = []string{"mode", "url", "bypass", "auth", "negotiate"}

func (b nodeBuilder) proxy(proxy engine.Proxy) *yaml.Node {
	node := mappingNode()
	setField(node, "mode", b.text(proxy.Mode))
	setField(node, "url", b.text(proxy.URL))
	setField(node, "bypass", b.text(proxy.Bypass))
	setField(node, "auth", b.text(proxy.Auth))
	return filledMapping(node)
}

func readProxy(node *yaml.Node, failure *error) engine.Proxy {
	fields := readFields(node, proxyKeys, failure)
	return engine.Proxy{
		Mode:   fields.text("mode"),
		URL:    fields.text("url"),
		Bypass: fields.text("bypass"),
		Auth:   engine.ProxyAuthOf(fields.text("auth"), fields.flag("negotiate", false)),
	}
}
