package importer

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	fileCall     = "$file"
	templateCall = "$template"
)

func (c *collector) fileBody(call, location string) (string, bool) {
	location = strings.TrimSpace(location)
	if !c.inPlace || location == "" || strings.ContainsAny(location, "(){}") {
		return "", false
	}
	return variableOpen + call + "(" + location + ")" + variableClose, true
}

func inlineBodyType(bodyType string) string {
	if bodyType == engine.BodyForm || bodyType == engine.BodyMultipart {
		return engine.BodyText
	}
	return bodyType
}
