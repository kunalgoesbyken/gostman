package siteheaders

import (
	_ "embed"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
)

//go:embed rules.json
var rulesJSON []byte

const contentSecurityPolicy = "Content-Security-Policy"

type Rule struct {
	Exact   []string          `json:"exact"`
	Prefix  []string          `json:"prefix"`
	Headers map[string]string `json:"headers"`
}

type ruleFile struct {
	PagePolicy          string `json:"pagePolicy"`
	SandboxWorkerPrefix string `json:"sandboxWorkerPrefix"`
	SandboxPolicy       string `json:"sandboxPolicy"`
	Rules               []Rule `json:"rules"`
}

var site = jsonvalue.Embedded[ruleFile](rulesJSON)

var (
	SandboxWorkerPrefix = site.SandboxWorkerPrefix
	SandboxPolicy       = site.SandboxPolicy
)

func Rules() []Rule {
	page := Rule{Prefix: []string{"/"}, Headers: map[string]string{contentSecurityPolicy: site.PagePolicy}}
	sandbox := Rule{Prefix: []string{site.SandboxWorkerPrefix}, Headers: map[string]string{contentSecurityPolicy: site.SandboxPolicy}}
	return append(append([]Rule{page}, site.Rules...), sandbox)
}

func (r Rule) Applies(urlPath string) bool {
	return slices.Contains(r.Exact, urlPath) || slices.ContainsFunc(r.Prefix, func(prefix string) bool { return strings.HasPrefix(urlPath, prefix) })
}
