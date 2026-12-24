package importer

import (
	"encoding/json"
	"encoding/xml"
	"path"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/yamlvalue"
)

const (
	FormatAuto     = "auto"
	FormatInsomnia = "insomnia"
	FormatHAR      = "har"
	FormatWSDL     = "wsdl"
	FormatBruno    = "bruno"
	FormatPostman  = "postman"
	FormatOpenAPI  = "openapi"
	FormatGostman  = "gostman"
	FormatHTTP     = "http"

	kindInsomnia              = "insomnia"
	kindHAR                   = "har"
	kindWSDL                  = "wsdl"
	kindSchema                = "schema"
	kindPostmanCollection     = "postman-collection"
	kindPostmanEnvironment    = "postman-environment"
	kindPostmanDump           = "postman-dump"
	kindPostmanLegacy         = "postman-legacy"
	kindPostmanV3Collection   = "postman-v3-collection"
	kindPostmanV3Definition   = "postman-v3-definition"
	kindPostmanV3Request      = "postman-v3-request"
	kindPostmanV3Resource     = "postman-v3-resource"
	kindPostmanV3Environment  = "postman-v3-environment"
	kindOpenAPI               = "openapi"
	kindBruno                 = "bruno"
	kindBrunoConfig           = "bruno-config"
	kindOpenCollection        = "opencollection"
	kindOpenItem              = "opencollection-item"
	kindOpenEnvironment       = "opencollection-environment"
	kindBrunoEnvironment      = "bruno-environment"
	kindGostman               = "gostman"
	kindHTTP                  = "http"
	kindHTTPEnvironment       = "http-environment"
	kindHoppscotch            = "hoppscotch"
	kindHoppscotchEnvironment = "hoppscotch-environment"
	kindThunder               = "thunder"
	kindThunderEnvironment    = "thunder-environment"
	kindFirecamp              = "firecamp"
	kindHTTPie                = "httpie"
	kindHurl                  = "hurl"
	kindCurl                  = "curl"
	kindRAML                  = "raml"
	kindBlueprint             = "blueprint"
	kindUnknown               = ""
	postmanSchemaMarker       = "getpostman.com/json/collection"
	postmanReplyCollection    = "collection"
	postmanReplyEnvironment   = "environment"
	insomniaExportType        = "export"
	wsdlNamespace             = "http://schemas.xmlsoap.org/wsdl/"
	wsdl2Namespace            = "http://www.w3.org/ns/wsdl"
	schemaNamespace           = "http://www.w3.org/2001/XMLSchema"
	brunoCollectionFile       = "collection.bru"
	brunoFolderFile           = "folder.bru"
	brunoEnvironmentsFolder   = "environments"
	brunoExtension            = ".bru"
)

var importableExtensions = map[string]bool{hurlExtension: true, ".raml": true, ".apib": true, ".md": true, ".json": true, ".yml": true, ".yaml": true, ".xml": true, ".wsdl": true, ".xsd": true, ".har": true, ".txt": true, shellExtension: true, curlExtension: true, httpExtension: true, restExtension: true}

var kindFormats = map[string]string{
	kindInsomnia:              FormatInsomnia,
	kindHAR:                   FormatHAR,
	kindWSDL:                  FormatWSDL,
	kindSchema:                FormatWSDL,
	kindPostmanCollection:     FormatPostman,
	kindPostmanEnvironment:    FormatPostman,
	kindPostmanDump:           FormatPostman,
	kindPostmanLegacy:         FormatPostman,
	kindPostmanV3Collection:   FormatPostman,
	kindPostmanV3Definition:   FormatPostman,
	kindPostmanV3Request:      FormatPostman,
	kindPostmanV3Resource:     FormatPostman,
	kindPostmanV3Environment:  FormatPostman,
	kindOpenAPI:               FormatOpenAPI,
	kindBruno:                 FormatBruno,
	kindBrunoConfig:           FormatBruno,
	kindOpenCollection:        FormatBruno,
	kindOpenItem:              FormatBruno,
	kindOpenEnvironment:       FormatBruno,
	kindBrunoEnvironment:      FormatBruno,
	kindGostman:               FormatGostman,
	kindHTTP:                  FormatHTTP,
	kindHTTPEnvironment:       FormatHTTP,
	kindHoppscotch:            FormatHoppscotch,
	kindHoppscotchEnvironment: FormatHoppscotch,
	kindThunder:               FormatThunder,
	kindThunderEnvironment:    FormatThunder,
	kindFirecamp:              FormatFirecamp,
	kindHTTPie:                FormatHTTPie,
	kindHurl:                  FormatHurl,
	kindCurl:                  FormatCurl,
	kindRAML:                  FormatRAML,
	kindBlueprint:             FormatBlueprint,
}

type document struct {
	file File
	kind string
	data any
	err  error
}

func decodeStructured(source string) (any, error) {
	trimmed := strings.TrimSpace(source)
	if trimmed == "" {
		return nil, errEmpty
	}
	if trimmed[0] == '{' || trimmed[0] == '[' {
		decoder := json.NewDecoder(strings.NewReader(trimmed))
		decoder.UseNumber()
		var value any
		if err := decoder.Decode(&value); err != nil {
			return nil, err
		}
		return value, nil
	}
	return yamlvalue.Decode([]byte(trimmed))
}

func classify(file File, format string) document {
	doc := document{file: file}
	trimmed := strings.TrimSpace(file.Text)
	foreignTextKind := classifyForeignText(file.Name, trimmed)
	switch {
	case !importableName(file.Name):
		doc.err = unsupportedType(file.Name)
	case trimmed == "":
		doc.err = errEmpty
	case isHTTPFileName(file.Name):
		doc.kind = kindHTTP
	case foreignTextKind != kindUnknown:
		doc.kind = foreignTextKind
	case looksLikeCurl(file.Name, trimmed, format == FormatCurl):
		doc.kind = kindCurl
	case strings.HasPrefix(trimmed, "<"):
		doc.kind = classifyXML(trimmed)
	case path.Ext(strings.ToLower(file.Name)) == brunoExtension || looksLikeBru(trimmed):
		doc.kind = kindBruno
	case looksLikeHTTP(trimmed):
		doc.kind = kindHTTP
	default:
		doc.data, doc.err = decodeNamed(file.Name, trimmed)
		if doc.err == nil {
			doc.data = unwrapPostmanReply(doc.data)
			doc.kind = classifyNamed(file.Name, doc.data)
			doc.data = orderedPostmanV3(doc.kind, doc.data, trimmed)
		}
		if (doc.err != nil || doc.kind == kindUnknown) && !hasStructuredName(file.Name) {
			doc.kind, doc.err = kindUnknown, describeText(file.Text, trimmed, doc.err)
		}
	}
	return doc
}

func Recognize(name, text string) string {
	return kindFormats[classify(File{Name: name, Text: text}, FormatAuto).kind]
}

func importableName(name string) bool {
	extension := path.Ext(strings.ToLower(name))
	return extension == "" || extension == brunoExtension || importableExtensions[extension]
}

func unsupportedType(name string) error {
	return locales.Errorf(locales.ImporterUnsupportedType, locales.Params{"type": path.Ext(strings.ToLower(name))})
}

func classifyXML(source string) string {
	decoder := xml.NewDecoder(strings.NewReader(source))
	for {
		token, err := decoder.Token()
		if err != nil {
			return kindUnknown
		}
		start, ok := token.(xml.StartElement)
		if !ok {
			continue
		}
		return xmlKind(start)
	}
}

func xmlKind(start xml.StartElement) string {
	switch {
	case start.Name.Local == "definitions" && start.Name.Space == wsdlNamespace:
		return kindWSDL
	case start.Name.Local == "description" && start.Name.Space == wsdl2Namespace:
		return kindWSDL
	case start.Name.Local == "schema" && start.Name.Space == schemaNamespace:
		return kindSchema
	}
	return kindUnknown
}

func classifyStructured(data any) string {
	root := object(data)
	if root == nil {
		return kindUnknown
	}
	info := object(root["info"])
	switch {
	case text(root["_type"]) == insomniaExportType && root["resources"] != nil:
		return kindInsomnia
	case isInsomniaV5(text(root["type"])):
		return kindInsomnia
	case object(root["log"]) != nil && object(root["log"])["entries"] != nil:
		return kindHAR
	case strings.Contains(text(info["schema"]), postmanSchemaMarker) || info["_postman_id"] != nil:
		return kindPostmanCollection
	case isPostmanDump(root):
		return kindPostmanDump
	case root["_postman_variable_scope"] != nil || isPostmanEnvironment(root):
		return kindPostmanEnvironment
	case root["openapi"] != nil || root["swagger"] != nil:
		return kindOpenAPI
	case root["opencollection"] != nil:
		return kindOpenCollection
	case root["gostman"] != nil:
		return kindGostman
	case object(root[restClientEnvironments]) != nil:
		return kindHTTPEnvironment
	case text(root["type"]) == "collection" && text(root["name"]) != "":
		return kindBrunoConfig
	case text(info["type"]) == kindBrunoEnvironment:
		return kindBrunoEnvironment
	case text(info["type"]) != "" && text(info["name"]) != "":
		return kindOpenItem
	case isOpenEnvironment(root):
		return kindOpenEnvironment
	case isPostmanLegacy(root):
		return kindPostmanLegacy
	}
	return kindUnknown
}

func isPostmanLegacy(root map[string]any) bool {
	requests := objects(root["requests"])
	return root["info"] == nil && root["item"] == nil && len(requests) > 0 && text(requests[0]["method"]) != "" && text(requests[0]["url"]) != ""
}

func unwrapPostmanReply(data any) any {
	root := object(data)
	if len(root) != 1 {
		return data
	}
	for _, key := range []string{postmanReplyCollection, postmanReplyEnvironment} {
		inner := object(root[key])
		if kind := classifyStructured(inner); inner != nil && (kind == kindPostmanCollection || kind == kindPostmanEnvironment) {
			return inner
		}
	}
	return data
}

func isOpenEnvironment(root map[string]any) bool {
	variables, listed := root["variables"].([]any)
	if !listed || text(root["name"]) != "" {
		return listed
	}
	entries := objects(variables)
	return len(entries) > 0 && len(entries) == len(variables) && text(entries[0]["name"]) != ""
}

func isPostmanDump(root map[string]any) bool {
	_, collections := root["collections"].([]any)
	_, environments := root["environments"].([]any)
	return collections && environments
}

func isPostmanEnvironment(root map[string]any) bool {
	values := objects(root["values"])
	if len(values) == 0 || text(root["name"]) == "" {
		return false
	}
	_, hasKey := values[0]["key"]
	return hasKey
}

func looksLikeBru(source string) bool {
	line, _, _ := strings.Cut(source, "\n")
	line = strings.TrimSpace(line)
	name, found := strings.CutSuffix(line, " {")
	if !found {
		name, found = strings.CutSuffix(line, " [")
	}
	return found && brunoBlocks[name]
}
