package importer

import (
	"encoding/json"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
)

var (
	formatsKeepingUnwritten = setOf(ExportHTTP, ExportHurl)
	formatsWritingFileBody  = setOf(ExportHTTP, ExportCurl, ExportOpenAPI, ExportOpenAPIYAML)
)

func withoutUnwritable(format string, requests []workspace.Request, left *flagSet) []workspace.Request {
	kept := make([]workspace.Request, 0, len(requests))
	for _, request := range requests {
		if unwrittenProtocol(request) == "" {
			kept = append(kept, request)
			continue
		}
		left.flag(locales.ImporterExportRequestLeft, request.Name)
		if formatsKeepingUnwritten[format] {
			kept = append(kept, request)
		}
	}
	return kept
}

func writableHeader(key string) bool {
	return !strings.Contains(key, ":")
}

func flagUnwrittenParts(format string, requests []workspace.Request, left *flagSet) {
	for _, request := range requests {
		if _, _, ok := binaryFile(request); ok && !formatsWritingFileBody[format] {
			left.flag(locales.ImporterExportBodyLeft, request.Name)
		}
		if hasExamples(request) {
			left.flag(locales.ImporterExportExamplesLeft, request.Name)
		}
	}
}

func binaryFile(request workspace.Request) (string, string, bool) {
	var file struct {
		FileName    string `json:"fileName"`
		ContentType string `json:"contentType"`
	}
	if request.BodyType != engine.BodyBinary || json.Unmarshal([]byte(request.Body), &file) != nil {
		return "", "", false
	}
	contentType := file.ContentType
	if contentType == "" {
		contentType = binaryMime
	}
	return attachedName(file.FileName), contentType, true
}

func hasSignIn(auth engine.Auth) bool {
	switch auth.Type {
	case "", authNone, engine.AuthInherit:
		return false
	}
	return true
}

func hasExamples(request workspace.Request) bool {
	var examples []json.RawMessage
	return strings.TrimSpace(request.Examples) != "" && json.Unmarshal([]byte(request.Examples), &examples) == nil && len(examples) > 0
}
