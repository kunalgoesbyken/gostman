package importer

import (
	"net/url"
	"path"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/loopback"
)

const (
	FormatCurl     = "curl"
	shellExtension = ".sh"
	curlExtension  = ".curl"
	textExtension  = ".txt"
	maxCurlSkips   = 20
	maxLeadLines   = 1000
	maxLeadBytes   = 512
)

func looksLikeCurl(name, source string, explicit bool) bool {
	extension := path.Ext(strings.ToLower(name))
	switch {
	case extension == shellExtension || extension == curlExtension || (engine.HasShebang(source) || explicit) && isPlainText(extension):
		return len(engine.ParseCurlScript(source, 1)) > 0
	case isPlainText(extension) && mentionsCurlFirst(source):
		entry, found := engine.LeadingCurl(source)
		return found && (entry.Err != nil || plausibleAddress(entry.Request.URL))
	}
	return false
}

func mentionsCurlFirst(source string) bool {
	for _, line := range strings.SplitN(source, "\n", maxLeadLines) {
		line = strings.TrimSpace(line)
		if line != "" && !strings.HasPrefix(line, "#") {
			return strings.Contains(strings.ToLower(line[:min(len(line), maxLeadBytes)]), "curl")
		}
	}
	return false
}

func isPlainText(extension string) bool {
	return extension == "" || extension == textExtension
}

func plausibleAddress(address string) bool {
	switch {
	case strings.Contains(address, "://"), strings.Contains(address, variableOpen):
		return true
	case address == loopback.LocalName, strings.HasPrefix(address, loopback.LocalName+":"), strings.HasPrefix(address, loopback.LocalName+"/"):
		return true
	}
	dot := strings.Index(address, ".")
	return dot >= 0 && dot < len(address)-1
}

func curlRequestName(request engine.Request) string {
	parsed, err := url.Parse(request.URL)
	if err != nil || parsed.Path == "" {
		return defaultRequestName(request.Method, request.URL)
	}
	return request.Method + " " + parsed.Path
}

func (c *collector) readCurl(doc document) {
	entries := engine.ParseCurlScript(doc.file.Text, c.limit+1)
	name := strings.TrimSuffix(doc.file.Name, path.Ext(doc.file.Name))
	c.read(name, FormatCurl, func() {
		unread := 0
		for index, entry := range entries {
			if entry.Err == nil {
				c.curlRequest(entry)
				continue
			}
			if unread++; unread <= maxCurlSkips {
				c.skip(locales.ImporterSkipCurlCommand, locales.Params{"file": doc.file.Name, "number": index + 1, "detail": entry.Err.Error()})
			}
		}
		if unread > maxCurlSkips {
			c.skip(locales.ImporterSkipCurlMore, locales.Params{"file": doc.file.Name, "count": unread - maxCurlSkips})
		}
	})
}

func (c *collector) curlRequest(entry engine.CurlScriptEntry) {
	for _, said := range entry.Notices {
		if said.Code == locales.EngineCurlNoRedirects {
			c.noteOnce(FormatCurl, said)
		} else {
			c.warnOnce(FormatCurl, said)
		}
	}
	parsed := entry.Request
	request := parts{
		name:     cleanName(entry.Name, curlRequestName(parsed)),
		method:   parsed.Method,
		url:      parsed.URL,
		headers:  readRows(parsed.Headers),
		body:     parsed.Body,
		bodyType: parsed.BodyType,
		options:  parsed.Options,
	}
	if parsed.Auth.Type != "" {
		auth := parsed.Auth
		request.auth = &auth
	}
	if parsed.BodyType == engine.BodyMultipart {
		request.needsFiles = anyFile(readRows(parsed.Body))
	}
	request.needsFiles = request.needsFiles || engine.ReadsFiles(parsed.Body)
	c.build(request, "")
}
