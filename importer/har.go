package importer

import (
	"net/url"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	templateOpen    = "{{"
	schemeSeparator = "://"
)

var staticMimePrefixes = []string{"image/", "font/", "audio/", "video/", "text/css", "text/javascript", "application/javascript", "application/x-javascript", "application/font", "application/x-font", "application/vnd.ms-fontobject", "application/wasm", "application/x-shockwave-flash"}

var ignoredHARHeaders = map[string]bool{
	"host": true, "content-length": true, "connection": true, "cookie": true, "proxy-connection": true, "keep-alive": true, "transfer-encoding": true,
}

type Options struct {
	SkipStatic     bool `json:"skipStatic"`
	IncludeSecrets bool `json:"includeSecrets"`
	InPlace        bool `json:"-"`
}

func (c *collector) readHAR(doc document, options Options) {
	root := object(object(doc.data)["log"])
	name := cleanName(strings.TrimSuffix(doc.file.Name, ".har"), "HAR")
	c.read(name, FormatHAR, func() {
		rootID := c.addFolder(name, "")
		hosts := map[string]string{}
		seen := map[string]bool{}
		duplicates, assets := 0, 0
		for _, entry := range objects(root["entries"]) {
			source := object(entry["request"])
			if source == nil {
				continue
			}
			if options.SkipStatic && isStaticAsset(object(object(entry["response"])["content"])) {
				assets++
				continue
			}
			identity := entryIdentity(source)
			if seen[identity] {
				duplicates++
				continue
			}
			seen[identity] = true
			c.harRequest(source, rootID, hosts)
		}
		c.noteSkipped(duplicates, locales.ImporterSkipDuplicateRequests)
		c.noteSkipped(assets, locales.ImporterSkipStaticAssets)
	})
}

func (c *collector) noteSkipped(count int, code locales.Code) {
	if count > 0 {
		c.skip(code, locales.Params{"count": count})
	}
}

func isStaticAsset(content map[string]any) bool {
	mime := strings.ToLower(text(content["mimeType"]))
	return slices.ContainsFunc(staticMimePrefixes, func(prefix string) bool { return strings.HasPrefix(mime, prefix) })
}

func entryIdentity(source map[string]any) string {
	return text(source["method"]) + " " + text(source["url"]) + "\n" + text(object(source["postData"])["text"])
}

func (c *collector) harRequest(source map[string]any, rootID string, hosts map[string]string) {
	address := text(source["url"])
	target, ok := parseHARAddress(address)
	if !ok {
		c.skip(locales.ImporterSkipBadAddress, locales.Params{"address": address})
		return
	}
	folderID, known := hosts[target.host]
	if !known {
		folderID = c.addFolder(target.host, rootID)
		hosts[target.host] = folderID
	}
	headers := harHeaders(source["headers"])
	request := parts{
		name:        text(source["method"]) + " " + target.path,
		method:      text(source["method"]),
		url:         address,
		headers:     headers,
		description: cookieNote(source["cookies"]),
	}
	harBody(object(source["postData"]), &request)
	c.build(request, folderID)
}

type harAddress struct {
	host string
	path string
}

func parseHARAddress(address string) (harAddress, bool) {
	if parsed, err := url.Parse(address); err == nil && parsed.Host != "" {
		return harAddress{host: parsed.Host, path: requestTarget(parsed.Host, parsed.Path)}, true
	}
	return parseTemplatedAddress(address)
}

func parseTemplatedAddress(address string) (harAddress, bool) {
	if !strings.Contains(address, templateOpen) {
		return harAddress{}, false
	}
	_, rest, hasScheme := strings.Cut(address, schemeSeparator)
	if !hasScheme {
		rest = address
	}
	end := strings.IndexAny(rest, "/?#")
	if end < 0 {
		end = len(rest)
	}
	host := rest[:end]
	if !strings.Contains(host, templateOpen) {
		return harAddress{}, false
	}
	path, _, _ := strings.Cut(rest[end:], "?")
	path, _, _ = strings.Cut(path, "#")
	return harAddress{host: host, path: requestTarget(host, path)}, true
}

func requestTarget(host, path string) string {
	if path == "" || path == "/" {
		return host
	}
	return path
}

func harHeaders(value any) []row {
	var rows []row
	for _, entry := range objects(value) {
		name := text(entry["name"])
		if strings.HasPrefix(name, ":") || ignoredHARHeaders[strings.ToLower(name)] {
			continue
		}
		rows = append(rows, row{Key: name, Value: text(entry["value"]), Enabled: true})
	}
	return keyedRows(rows)
}

func cookieNote(value any) string {
	var names []string
	for _, entry := range objects(value) {
		names = append(names, text(entry["name"]))
	}
	if len(names) == 0 {
		return ""
	}
	return "Cookies sent in the capture (values not imported): " + strings.Join(names, ", ")
}

func harBody(post map[string]any, request *parts) {
	if post == nil {
		return
	}
	mime := text(post["mimeType"])
	bodyType := bodyTypeOfMime(mime)
	params := harParams(post["params"], bodyType)
	switch {
	case len(params) > 0 && (bodyType == engine.BodyForm || bodyType == engine.BodyMultipart):
		request.body, request.bodyType = jsonList(params), bodyType
		request.needsFiles = anyFile(params)
	case text(post["text"]) != "":
		request.body, request.bodyType = text(post["text"]), bodyType
	}
}

func harParams(value any, bodyType string) []row {
	var rows []row
	for _, entry := range objects(value) {
		candidate := row{Key: text(entry["name"]), Value: text(entry["value"]), Enabled: true}
		if bodyType == engine.BodyMultipart {
			candidate.Type = rowTypeText
			if fileName := text(entry["fileName"]); fileName != "" {
				candidate = row{Key: candidate.Key, Enabled: true, Type: rowTypeFile, FileName: baseName(fileName), ContentType: text(entry["contentType"])}
			}
		}
		rows = append(rows, candidate)
	}
	return keyedRows(rows)
}
