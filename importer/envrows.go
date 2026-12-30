package importer

import (
	"cmp"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type secretRef struct {
	Provider string `json:"provider"`
	Path     string `json:"path"`
	Field    string `json:"field,omitempty"`
	Version  string `json:"version,omitempty"`
}

type envVariable struct {
	name    string
	value   string
	enabled bool
	secret  bool
	ref     *secretRef
}

type variableFlags struct {
	Secret  bool       `json:"secret,omitempty"`
	Enabled *bool      `json:"enabled,omitempty"`
	Ref     *secretRef `json:"ref,omitempty"`
	workspace.VariableDetails
}

type environmentDraft struct {
	name      string
	color     string
	extends   string
	global    bool
	folder    string
	variables []envVariable
}

func (v envVariable) flags() variableFlags {
	flags := variableFlags{Secret: v.secret || v.ref != nil}
	if !v.enabled {
		disabled := false
		flags.Enabled = &disabled
	}
	return flags
}

func inFolder(drafts []environmentDraft, folderID string) []environmentDraft {
	for index := range drafts {
		drafts[index].folder = folderID
	}
	return drafts
}

func (c *collector) addDraftEnvironments(drafts []environmentDraft) {
	ids := make([]string, len(drafts))
	named := map[string]string{}
	for index, draft := range drafts {
		ids[index] = newID()
		named[draft.name] = ids[index]
	}
	var orphans []locales.Message
	for index, draft := range drafts {
		parent := ""
		if draft.extends != "" {
			parent = named[draft.extends]
		}
		if draft.extends != "" && parent == "" {
			orphans = append(orphans, locales.New(locales.ImporterEnvironmentExtends, locales.Params{"name": draft.name, "parent": draft.extends}))
		}
		c.addDraftEnvironment(draft, ids[index], parent)
	}
	for _, orphan := range orphans {
		c.lead(orphan)
	}
}

func variableTables(variables []envVariable) (map[string]string, map[string]variableFlags) {
	values := map[string]string{}
	flags := map[string]variableFlags{}
	for _, variable := range variables {
		if variable.name == "" {
			continue
		}
		values[variable.name] = variable.value
		if entry := variable.flags(); entry != (variableFlags{}) {
			flags[variable.name] = entry
		}
	}
	return values, flags
}

func (c *collector) addDraftEnvironment(draft environmentDraft, id, parent string) {
	values, flags := variableTables(draft.variables)
	environment := workspace.Environment{Id: id, Name: cleanName(draft.name, untitledEnvironment), Variables: objectJSON(values), Meta: cmp.Or(marksText(flags), "{}"), Color: draft.color, Extends: parent}
	c.noteReferences(environment.Name, draft.variables)
	if draft.global {
		c.Globals = append(c.Globals, environment)
		return
	}
	environment.FolderId = draft.folder
	c.Environments = append(c.Environments, environment)
}

func (c *collector) noteReferences(environment string, variables []envVariable) {
	byProvider := map[string][]string{}
	var providers []string
	for _, variable := range variables {
		if variable.ref == nil {
			continue
		}
		if _, seen := byProvider[variable.ref.Provider]; !seen {
			providers = append(providers, variable.ref.Provider)
		}
		byProvider[variable.ref.Provider] = append(byProvider[variable.ref.Provider], variable.name+" ("+variable.ref.place()+")")
	}
	for _, provider := range providers {
		c.lead(locales.New(locales.ImporterExternalSecrets, locales.Params{"environment": environment, "names": listNames(byProvider[provider]), "provider": provider}))
	}
}
