package importer

import (
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"path"
	"strings"
	"unicode"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	ExportBruno       = "bruno"
	ExportOpenAPI     = "openapi"
	ExportOpenAPIYAML = "openapi-yaml"
	ExportCurl        = "curl"
	ExportHAR         = "har"
	ExportHTTP        = "http"

	exportName     = "Gostman"
	maxStemRunes   = 100
	fallbackStem   = "request"
	folderFallback = "folder"
)

var foldersWithoutSettings = map[string]bool{ExportOpenAPI: true, ExportOpenAPIYAML: true, ExportHAR: true, ExportHTTP: true, ExportHurl: true}

var formatNames = map[string]string{ExportOpenAPI: "OpenAPI", ExportOpenAPIYAML: "OpenAPI", ExportHAR: "HAR", ExportHTTP: "the .http format", ExportHurl: "Hurl"}

type exportTree struct {
	folders  map[string][]workspace.Folder
	requests map[string][]workspace.Request
	siblings map[string][]workspace.Sibling
	tests    map[string]string
}

func Export(format string, collection workspace.Collection, options Options) ([]File, string, Report, error) {
	var withheld []string
	if format != ExportCurl && !options.IncludeSecrets {
		var messages []locales.Message
		collection, _, messages = RedactSecrets(collection)
		withheld = MessageTexts(messages)
	}
	var fallbacks Report
	if format != ExportCurl {
		collection, fallbacks = WithoutFallbacks(collection)
	}
	var files []File
	var report Report
	var err error
	var left flagSet
	var problems []workspace.LinkProblem
	collection.Requests, problems = workspace.ResolveLinks(collection.Requests)
	collection.Requests = withoutUnwritable(format, collection.Requests, &left)
	collection.Requests = withWritableMethods(format, collection.Requests, &left)
	flagUnwrittenParts(format, collection.Requests, &left)
	if foldersWithoutSettings[format] {
		var inlined int
		collection, inlined = inheritedCollection(collection, withInherited)
		report.Notes = appendCounted(report.Notes, messageExportFolderSettings, inlined, formatNames[format])
	}
	switch format {
	case ExportBruno:
		_, draft := adaptCollection(brunoTarget, collection)
		adapted, scripts := adaptCollection(brunoTarget.withRequests(brunoRequestPaths(collection, draft.tests)), collection)
		files, report = exportBruno(adapted, scripts.tests, &left), scripts.report()
		report.Warnings = append(report.Warnings, brunoOrderWarnings(adapted)...)
	case ExportOpenAPI:
		files, err = exportOpenAPI(collection, &left)
	case ExportOpenAPIYAML:
		files, err = exportOpenAPIYAML(collection, &left)
	case ExportCurl:
		var unchecked []string
		files, unchecked = exportCurl(collection, options, &left)
		withheld = MessageTexts(WithheldMessages(nil, nil, unchecked))
	case ExportHAR:
		files, err = exportHAR(collection, &left)
	case ExportHTTP:
		files = exportHTTP(collection, options, &left)
	case ExportHurl:
		files = exportHurl(collection, &left)
	default:
		return nil, "", report, fmt.Errorf("unknown export format %q; choose bruno, openapi, openapi-yaml, curl, har, http or hurl", format)
	}
	if err != nil {
		return nil, "", report, err
	}
	report.Notes = append(report.Notes, fallbacks.Notes...)
	report.Warnings = append(report.Warnings, fallbacks.Warnings...)
	report.Warnings = append(report.Warnings, left.warnings()...)
	report.Warnings = append(report.Warnings, withheld...)
	report.Warnings = append(report.Warnings, SkippedLinks(problems)...)
	report.Warnings = appendCounted(report.Warnings, messageExportDepth, requestsPastDepth(collection), limits.MaxFolderDepth)
	if len(files) <= 1 {
		return files, "", report, nil
	}
	archive, err := zipFiles(files)
	return files, archive, report, err
}

func requestsPastDepth(collection workspace.Collection) int {
	parents := make(map[string]string, len(collection.Folders))
	for _, folder := range collection.Folders {
		parents[folder.Id] = folder.ParentId
	}
	var count int
	for _, request := range collection.Requests {
		depth := 0
		for id := request.FolderId; id != "" && depth <= limits.MaxFolderDepth; id = parents[id] {
			depth++
		}
		if depth > limits.MaxFolderDepth {
			count++
		}
	}
	return count
}

func exportedTimeoutMs(options engine.Options) (int, bool) {
	switch {
	case options.TimeoutMs == engine.NoTimeoutMs:
		return 0, true
	case options.TimeoutMs > 0:
		return options.TimeoutMs, true
	}
	return 0, false
}

func WithheldMessages(placeholders, blanked, unchecked []string) []locales.Message {
	var messages []locales.Message
	if len(blanked) > 0 {
		messages = append(messages, locales.New(locales.ImporterExportBlanked, locales.Params{"names": listNames(blanked), "count": len(blanked)}))
	}
	if len(placeholders) > 0 {
		messages = append(messages, locales.New(locales.ImporterExportPlaceholders, locales.Params{"names": listNames(placeholders), "count": len(placeholders)}))
	}
	if len(unchecked) > 0 {
		messages = append(messages, locales.New(locales.ImporterExportUnchecked, locales.Params{"names": listNames(unchecked), "count": len(unchecked)}))
	}
	return messages
}

func MessageTexts(messages []locales.Message) []string {
	texts := make([]string, len(messages))
	for index, message := range messages {
		texts[index] = message.String()
	}
	return texts
}

func SkippedLinks(problems []workspace.LinkProblem) []string {
	warnings := make([]string, len(problems))
	for index, problem := range problems {
		warnings[index] = locales.New(locales.ImporterLinkSkipped, locales.Params{"problem": problem.Message}).String()
	}
	return warnings
}

func zipFiles(files []File) (string, error) {
	var buffer bytes.Buffer
	writer := zip.NewWriter(&buffer)
	for _, file := range files {
		entry, err := writer.Create(file.Name)
		if err != nil {
			return "", err
		}
		if _, err := entry.Write([]byte(file.Text)); err != nil {
			return "", err
		}
	}
	if err := writer.Close(); err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(buffer.Bytes()), nil
}

func buildTree(collection workspace.Collection) exportTree {
	tree := exportTree{folders: map[string][]workspace.Folder{}, requests: map[string][]workspace.Request{}}
	tree.siblings = workspace.SiblingGroups(collection.Folders, collection.Requests, collection.SharedOrder)
	for parent, siblings := range tree.siblings {
		for _, sibling := range siblings {
			if sibling.Folder != nil {
				tree.folders[parent] = append(tree.folders[parent], *sibling.Folder)
				continue
			}
			tree.requests[parent] = append(tree.requests[parent], *sibling.Request)
		}
	}
	return tree
}

func folderFiles[S any](tree exportTree, id, directory, extension string, scope S, used map[string]bool, depth int, enter func(folder workspace.Folder, outer S) S, render func(inner S, requests []workspace.Request) string) []File {
	if depth >= limits.MaxFolderDepth {
		return nil
	}
	var files []File
	for _, folder := range tree.folders[id] {
		stem := uniqueName(used, safeStem(folder.Name, folderFallback), "")
		inner := enter(folder, scope)
		if requests := tree.requests[folder.Id]; len(requests) > 0 {
			files = append(files, File{Name: path.Join(directory, stem+extension), Text: render(inner, requests)})
		}
		files = append(files, folderFiles(tree, folder.Id, path.Join(directory, stem), extension, inner, map[string]bool{}, depth+1, enter, render)...)
	}
	return files
}

func notSecretMark(entry map[string]any) *bool {
	if entry["secret"] != false {
		return nil
	}
	mark := false
	return &mark
}

func readRows(source string) []row {
	var decoded any
	if strings.TrimSpace(source) == "" || json.Unmarshal([]byte(source), &decoded) != nil {
		return nil
	}
	if entries := objects(decoded); entries != nil {
		rows := make([]row, 0, len(entries))
		for _, entry := range entries {
			rows = append(rows, row{
				Key: text(entry["key"]), Value: text(entry["value"]), Enabled: entry["enabled"] != false,
				Type: text(entry["type"]), FileName: text(entry["fileName"]), ContentType: text(entry["contentType"]),
				Secret: notSecretMark(entry),
			})
		}
		return keyedRows(rows)
	}
	return objectRows(object(decoded))
}

func objectRows(values map[string]any) []row {
	keys := jsonvalue.SortedKeys(values)
	rows := make([]row, 0, len(keys))
	for _, key := range keys {
		rows = append(rows, row{Key: key, Value: text(values[key]), Enabled: true})
	}
	return keyedRows(rows)
}

func enabledRows(rows []row) []row {
	var kept []row
	for _, candidate := range rows {
		if candidate.Enabled {
			kept = append(kept, candidate)
		}
	}
	return kept
}

func safeStem(name, fallback string) string {
	var out strings.Builder
	for _, r := range name {
		switch {
		case unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsMark(r) || r == '_' || r == '-' || r == ' ' || r == '(' || r == ')':
			out.WriteRune(r)
		default:
			out.WriteRune('-')
		}
	}
	stem := strings.Trim(strings.TrimSpace(clip(out.String(), maxStemRunes)), "-. ")
	if stem == "" {
		return fallback
	}
	if workspace.IsDeviceName(strings.ToLower(stem)) {
		return "_" + stem
	}
	return stem
}

func uniqueName(used map[string]bool, stem, extension string) string {
	for attempt := 1; ; attempt++ {
		candidate := stem + extension
		if attempt > 1 {
			candidate = fmt.Sprintf("%s (%d)%s", stem, attempt, extension)
		}
		key := strings.ToLower(candidate)
		if !used[key] {
			used[key] = true
			return candidate
		}
	}
}
