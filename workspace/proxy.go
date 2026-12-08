package workspace

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"gopkg.in/yaml.v3"
)

var proxyKeys = []string{"mode", "url", "bypass", "negotiate"}

func (b nodeBuilder) proxy(proxy engine.Proxy) *yaml.Node {
	node := mappingNode()
	setField(node, "mode", b.text(proxy.Mode))
	setField(node, "url", b.text(proxy.URL))
	setField(node, "bypass", b.text(proxy.Bypass))
	setField(node, "negotiate", setFlagNode(proxy.Negotiate))
	return filledMapping(node)
}

func readProxy(node *yaml.Node, failure *error) engine.Proxy {
	fields := readFields(node, proxyKeys, failure)
	return engine.Proxy{
		Mode:      fields.text("mode"),
		URL:       fields.text("url"),
		Bypass:    fields.text("bypass"),
		Negotiate: fields.flag("negotiate", false),
	}
}
