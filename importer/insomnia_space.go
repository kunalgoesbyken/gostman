package importer

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
)

func (s *insomniaImport) mocks(rootName, rootID string) {
	for _, server := range s.space.mocks {
		folderID := rootID
		if len(s.space.nodes) > 0 || cleanName(server.name, untitledFolder) != rootName {
			folderID = s.c.addFolder(server.name, rootID)
		}
		base := strings.TrimRight(server.url, "/")
		if base == "" {
			base = mockBaseVariable
		}
		for _, route := range server.routes {
			name := cleanName(text(route["name"]), "/")
			request := parts{name: name, method: text(route["method"]), url: base + "/" + strings.TrimPrefix(name, "/")}
			request.examples = s.c.savedExamples(name, []exampleDraft{{
				name:        text(route["statusText"]),
				status:      text(route["statusCode"]),
				headers:     s.rows(route["headers"]),
				body:        text(route["body"]),
				contentType: text(route["mimeType"]),
			}})
			s.c.build(request, folderID)
		}
		s.c.lead(locales.New(locales.ImporterInsomniaMock, locales.Params{"name": server.name}))
	}
}

func (s *insomniaImport) unitTests() {
	translation := unitTestDialect(s.targets)
	for _, test := range s.space.tests {
		index, built := s.built[test.requestID]
		if !built {
			s.c.skip(locales.ImporterUnitTestTarget, locales.Params{"suite": test.suite, "name": test.name})
			continue
		}
		request := &s.c.Requests[index]
		label := placeLabel(labelRequest, request.Name)
		code := s.c.translateScript(translation, label, stagePost, test.code)
		block := "test(" + strconv.Quote(test.suite+" / "+test.name) + ", async () => {\n" + indent(code) + "\n});"
		request.PostScript = joinScripts([]string{request.PostScript, block})
		s.c.flagUnique(locales.ImporterScripts, request.Name)
	}
}

func (s *insomniaImport) attachLinks() {
	rules := map[int][]extractor{}
	for _, link := range s.templates.links {
		index, built := s.built[link.requestID]
		if !built {
			continue
		}
		rules[index] = withRule(rules[index], link.rule)
		s.c.flagUnique(locales.ImporterResponseTags, s.c.Requests[index].Name)
	}
	for index, added := range rules {
		s.c.Requests[index].Extractors = jsonList(added)
	}
}

func (s *insomniaImport) environments() {
	space := s.space
	if space.base == nil {
		return
	}
	baseName := cleanName(text(space.base["name"]), baseEnvironmentName)
	if baseName == baseEnvironmentName {
		baseName = cleanName(space.name, baseEnvironmentName)
	}
	base := s.environmentVariables(space.base, baseName)
	inCollection := s.root != "" && !space.global
	var drafts []environmentDraft
	switch {
	case inCollection:
		s.c.addCollectionVariables(s.root, base)
	case len(base) > 0:
		drafts = append(drafts, environmentDraft{name: baseName, color: text(space.base["color"]), global: space.global, variables: base})
	}
	for _, sub := range space.subs {
		name := cleanName(text(sub["name"]), untitledEnvironment)
		draft := environmentDraft{name: name, color: text(sub["color"]), global: space.global, variables: s.environmentVariables(sub, name)}
		if !inCollection && len(base) > 0 && name != baseName {
			draft.extends = baseName
		}
		drafts = append(drafts, draft)
	}
	s.c.addDraftEnvironments(inFolder(drafts, s.root))
}

func (s *insomniaImport) environmentVariables(environment map[string]any, name string) []envVariable {
	variables := s.readEnvironmentVariables(environment, name)
	for _, variable := range variables {
		if strings.HasPrefix(variable.name, insomniaVaultRoot) && variable.value == "" {
			s.c.flag(locales.ImporterInsomniaVault, name+"/"+variable.name)
		}
	}
	return variables
}

func (s *insomniaImport) readEnvironmentVariables(environment map[string]any, name string) []envVariable {
	s.templates.owner = name
	private := flag(environment["isPrivate"]) || flag(object(environment["meta"])["isPrivate"])
	confidential := setOf(texts(environment["confidentialKeys"])...)
	var variables []envVariable
	if pairs := objects(environment["kvPairData"]); pairs != nil {
		for _, pair := range pairs {
			hidden := private || flag(pair["isConfidential"]) || confidential[text(pair["name"])]
			for _, variable := range s.pairVariables(pair) {
				variable.enabled, variable.secret = pair["enabled"] != false, variable.secret || hidden
				variables = append(variables, variable)
			}
		}
		return variables
	}
	for _, variable := range s.flatten(object(environment["data"])) {
		variable.secret = variable.secret || private || confidential[variable.name]
		variables = append(variables, variable)
	}
	return variables
}

func (s *insomniaImport) pairVariables(pair map[string]any) []envVariable {
	key, value := text(pair["name"]), text(pair["value"])
	switch text(pair["type"]) {
	case insomniaSecretType:
		return []envVariable{{name: insomniaVaultRoot + key, secret: true}}
	case insomniaJSONType:
		var parsed map[string]any
		if json.Unmarshal([]byte(value), &parsed) == nil && parsed != nil {
			return s.flatten(map[string]any{key: parsed})
		}
	}
	return []envVariable{{name: key, value: s.templates.convert(value)}}
}

func (s *insomniaImport) flatten(data map[string]any) []envVariable {
	var variables []envVariable
	var walk func(prefix string, value map[string]any, depth int)
	walk = func(prefix string, value map[string]any, depth int) {
		for _, key := range jsonvalue.SortedKeys(value) {
			item := value[key]
			if key == insomniaVault && prefix == "" {
				for _, secret := range jsonvalue.SortedKeys(object(item)) {
					variables = append(variables, envVariable{name: insomniaVaultRoot + secret, enabled: true, secret: true})
				}
				continue
			}
			if nested := object(item); nested != nil && depth < maxEnvironmentDepth {
				walk(prefix+key+".", nested, depth+1)
				continue
			}
			variables = append(variables, envVariable{name: prefix + key, value: s.templates.convert(text(item)), enabled: true})
		}
	}
	walk("", data, 0)
	return variables
}

func (s *insomniaImport) report(name string) {
	c := s.c
	for _, tag := range jsonvalue.SortedKeys(s.templates.unmapped) {
		owners := listNames(s.templates.unmapped[tag])
		if tag == filterMark {
			c.lead(locales.New(locales.ImporterLiquidFilters, locales.Params{"names": owners, "example": "{{ name | upcase }}"}))
			continue
		}
		c.lead(locales.New(locales.ImporterUnmappedTag, locales.Params{"tag": tag, "names": owners}))
	}
	if len(s.templates.files) > 0 {
		c.warn(RemarkFiles, locales.New(locales.ImporterFileTags, locales.Params{"names": listNames(s.templates.files), "example": "{{$file(path)}}"}))
	}
	if s.space.cookies > 0 {
		c.lead(locales.New(locales.ImporterInsomniaCookies, locales.Params{"name": name}))
	}
	if s.space.certificates > 0 {
		c.lead(locales.New(locales.ImporterInsomniaCertificates, locales.Params{"name": name, "count": s.space.certificates}))
	}
	if s.space.specFile != "" {
		c.lead(locales.New(locales.ImporterInsomniaSpecFile, locales.Params{"name": name, "file": s.space.specFile}))
	}
}
