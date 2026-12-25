package engine

import (
	"strings"

	"golang.org/x/net/http/httpguts"
)

type Challenge struct {
	Scheme string
	Params map[string]string
}

type challengeScanner struct {
	text     string
	position int
}

func ParseChallenges(headers []string) []Challenge {
	var challenges []Challenge
	for _, header := range headers {
		scanner := challengeScanner{text: header}
		for scanner.more() {
			name := scanner.token()
			if name == "" {
				scanner.skip()
				continue
			}
			if !scanner.consume('=') {
				challenges = append(challenges, Challenge{Scheme: strings.ToLower(name), Params: map[string]string{}})
				continue
			}
			parameter := scanner.value()
			if len(challenges) > 0 {
				challenges[len(challenges)-1].Params[strings.ToLower(name)] = parameter
			}
		}
	}
	return challenges
}

func FindChallenge(challenges []Challenge, scheme string) Challenge {
	for _, candidate := range challenges {
		if candidate.Scheme == scheme {
			return candidate
		}
	}
	return Challenge{Params: map[string]string{}}
}

func (s *challengeScanner) skipSeparators() {
	for s.position < len(s.text) && strings.IndexByte(" \t,", s.text[s.position]) >= 0 {
		s.position++
	}
}

func (s *challengeScanner) more() bool {
	s.skipSeparators()
	return s.position < len(s.text)
}

func (s *challengeScanner) skip() {
	s.position++
}

func (s *challengeScanner) token() string {
	start := s.position
	for s.position < len(s.text) && httpguts.ValidHeaderFieldName(s.text[s.position:s.position+1]) {
		s.position++
	}
	return s.text[start:s.position]
}

func (s *challengeScanner) consume(expected byte) bool {
	look := s.position
	for look < len(s.text) && (s.text[look] == ' ' || s.text[look] == '\t') {
		look++
	}
	if look < len(s.text) && s.text[look] == expected && !s.isToken68Padding(look) {
		s.position = look + 1
		return true
	}
	return false
}

func (s *challengeScanner) isToken68Padding(at int) bool {
	next := at + 1
	return next >= len(s.text) || s.text[next] == '=' || s.text[next] == ','
}

func (s *challengeScanner) value() string {
	for s.position < len(s.text) && (s.text[s.position] == ' ' || s.text[s.position] == '\t') {
		s.position++
	}
	if s.position >= len(s.text) || s.text[s.position] != '"' {
		start := s.position
		for s.position < len(s.text) && s.text[s.position] != ',' {
			s.position++
		}
		return strings.TrimSpace(s.text[start:s.position])
	}
	s.position++
	var quoted strings.Builder
	for s.position < len(s.text) && s.text[s.position] != '"' {
		if s.text[s.position] == '\\' && s.position+1 < len(s.text) {
			s.position++
		}
		quoted.WriteByte(s.text[s.position])
		s.position++
	}
	s.position++
	return quoted.String()
}
