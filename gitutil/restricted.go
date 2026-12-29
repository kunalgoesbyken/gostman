package gitutil

import (
	"context"
	"os"
	"slices"
	"strings"
	"sync"
)

const (
	settingsBudget   = 16 << 10
	ignoreSubmodules = "--ignore-submodules=dirty"
)

type setting struct {
	key   string
	value string
}

type settingsCache struct {
	mu    sync.Mutex
	args  []string
	known bool
}

var (
	trustedScopes = []string{"system", "global", "command"}
	worktreeReads = []string{"status", "diff"}

	fixedSettings = []setting{
		{"core.hooksPath", os.DevNull},
		{"core.pager", ""},
		{"core.editor", ""},
		{"sequence.editor", ""},
		{"core.sshCommand", ""},
		{"core.askPass", ""},
		{"core.gitProxy", ""},
		{"core.alternateRefsCommand", ""},
		{"diff.external", ""},
		{"gpg.program", ""},
		{"gpg.openpgp.program", ""},
		{"gpg.x509.program", ""},
		{"gpg.ssh.program", ""},
		{"gpg.ssh.defaultKeyCommand", ""},
		{"log.showSignature", "false"},
		{"credential.helper", ""},
		{"interactive.diffFilter", ""},
		{"gc.recentObjectsHook", ""},
	}

	namedSettings = map[string]string{
		"clean":    "",
		"smudge":   "",
		"process":  "",
		"required": "false",
		"textconv": "",
		"command":  "",
		"cmd":      "",
		"driver":   "",
		"helper":   "",
		"program":  "",
		"update":   "",
	}
)

func (r Repo) restrictedSettings() ([]string, error) {
	if r.settings == nil {
		return r.neutralized()
	}
	r.settings.mu.Lock()
	defer r.settings.mu.Unlock()
	if !r.settings.known {
		args, err := r.neutralized()
		if err != nil {
			return nil, err
		}
		r.settings.args, r.settings.known = args, true
	}
	return r.settings.args, nil
}

func (r Repo) neutralized() ([]string, error) {
	out, err := r.exec(context.Background(), localTimeout, nil, "config", "--show-scope", "--name-only", "--list", "-z")
	if err != nil {
		return nil, ErrUnchecked
	}
	args := make([]string, 0, 2*len(fixedSettings))
	for _, fixed := range fixedSettings {
		args = append(args, configFlag, fixed.key+"="+fixed.value)
	}
	seen := map[string]bool{}
	size := 0
	fields := strings.Split(out, "\x00")
	for index := 0; index+1 < len(fields); index += 2 {
		scope, key := fields[index], fields[index+1]
		value, named := namedSetting(key)
		if !named || seen[key] || slices.Contains(trustedScopes, scope) {
			continue
		}
		size += len(key)
		if strings.Contains(key, "=") || size > settingsBudget {
			return nil, ErrUnchecked
		}
		seen[key] = true
		args = append(args, configFlag, key+"="+value)
	}
	return args, nil
}

func namedSetting(key string) (string, bool) {
	last := strings.LastIndex(key, ".")
	if last == strings.Index(key, ".") {
		return "", false
	}
	value, found := namedSettings[key[last+1:]]
	return value, found
}

func restrictedArgs(args []string) []string {
	if len(args) == 0 || !slices.Contains(worktreeReads, args[0]) {
		return args
	}
	return append([]string{args[0], ignoreSubmodules}, args[1:]...)
}
