package awscreds

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/datafile"
)

const (
	sectionOpen    = '['
	sectionClose   = ']'
	keyValueSplit  = "="
	commentHash    = '#'
	commentSemi    = ';'
	kindProfile    = "profile"
	kindSSOSession = "sso-session"
	defaultProfile = "default"
)

type settings map[string]string

func parseINI(text string) map[string]settings {
	sections := map[string]settings{}
	var current settings
	for _, line := range strings.Split(strings.TrimPrefix(text, datafile.ByteOrderMark), "\n") {
		line = strings.TrimRight(line, "\r")
		trimmed := strings.TrimSpace(line)
		switch {
		case trimmed == "" || trimmed[0] == commentHash || trimmed[0] == commentSemi:
		case trimmed[0] == sectionOpen:
			current = sectionFor(sections, trimmed)
		case line[0] == ' ' || line[0] == '\t':
		case current != nil:
			if key, value, found := strings.Cut(trimmed, keyValueSplit); found {
				current[strings.ToLower(strings.TrimSpace(key))] = strings.TrimSpace(value)
			}
		}
	}
	return sections
}

func sectionFor(sections map[string]settings, line string) settings {
	end := strings.IndexByte(line, sectionClose)
	if end < 0 {
		return nil
	}
	header := strings.Join(strings.Fields(line[1:end]), " ")
	if sections[header] == nil {
		sections[header] = settings{}
	}
	return sections[header]
}

func configSection(header string) (kind, name string) {
	words := strings.Fields(header)
	switch {
	case len(words) == 1 && words[0] == defaultProfile:
		return kindProfile, defaultProfile
	case len(words) == 2 && (words[0] == kindProfile || words[0] == kindSSOSession):
		return words[0], words[1]
	}
	return "", ""
}
