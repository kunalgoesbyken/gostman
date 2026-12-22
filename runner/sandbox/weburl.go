package sandbox

import (
	"encoding/json"
	"fmt"
	"net/netip"
	"strconv"
	"strings"

	"golang.org/x/net/idna"
)

const (
	pathSet     = " \"#<>?`{}^|"
	querySet    = " \"#<>"
	specialSet  = "'"
	fragmentSet = " \"<>`"
	userSet     = " \"#<>?`{}/:;=@[\\]^|"
)

var specialPorts = map[string]string{"http": "80", "https": "443", "ws": "80", "wss": "443", "ftp": "21", "file": ""}

type webURL struct {
	Scheme   string
	Opaque   bool
	HasHost  bool
	User     string
	Password string
	Host     string
	Port     string
	Path     string
	Query    *string
	Fragment *string
}

type webURLParts struct {
	Href     string `json:"href"`
	Protocol string `json:"protocol"`
	Username string `json:"username"`
	Password string `json:"password"`
	Host     string `json:"host"`
	Hostname string `json:"hostname"`
	Port     string `json:"port"`
	Pathname string `json:"pathname"`
	Search   string `json:"search"`
	Hash     string `json:"hash"`
	Origin   string `json:"origin"`
}

func (u *webURL) special() bool {
	_, special := specialPorts[u.Scheme]
	return special
}

func encodeBytes(text, set string) string {
	var out strings.Builder
	for index := 0; index < len(text); index++ {
		character := text[index]
		if character < 0x20 || character > 0x7e || strings.IndexByte(set, character) >= 0 {
			fmt.Fprintf(&out, "%%%02X", character)
			continue
		}
		out.WriteByte(character)
	}
	return out.String()
}

func trimmedInput(input string) string {
	input = strings.TrimFunc(input, func(r rune) bool { return r <= 0x20 })
	return strings.NewReplacer("\t", "", "\n", "", "\r", "").Replace(input)
}

func schemeOf(input string) (scheme, rest string, found bool) {
	for index := 0; index < len(input); index++ {
		character := input[index]
		switch {
		case character >= 'a' && character <= 'z', character >= 'A' && character <= 'Z':
		case index > 0 && (character >= '0' && character <= '9' || character == '+' || character == '-' || character == '.'):
		case index > 0 && character == ':':
			return strings.ToLower(input[:index]), input[index+1:], true
		default:
			return "", input, false
		}
	}
	return "", input, false
}

func splitTail(rest string) (path string, query, fragment *string) {
	if at := strings.IndexByte(rest, '#'); at >= 0 {
		tail := rest[at+1:]
		fragment, rest = &tail, rest[:at]
	}
	if at := strings.IndexByte(rest, '?'); at >= 0 {
		tail := rest[at+1:]
		query, rest = &tail, rest[:at]
	}
	return rest, query, fragment
}

func parseAuthority(u *webURL, text string) bool {
	u.HasHost = true
	if at := strings.LastIndexByte(text, '@'); at >= 0 {
		credentials := text[:at]
		text = text[at+1:]
		user, password, _ := strings.Cut(credentials, ":")
		u.User, u.Password = encodeBytes(user, userSet), encodeBytes(password, userSet)
	}
	host, port := text, ""
	if !strings.HasPrefix(text, "[") {
		if at := strings.LastIndexByte(text, ':'); at >= 0 {
			host, port = text[:at], text[at+1:]
		}
	} else if end := strings.IndexByte(text, ']'); end >= 0 {
		host, port = text[:end+1], strings.TrimPrefix(text[end+1:], ":")
	}
	if port != "" {
		number, err := strconv.Atoi(port)
		if err != nil || number < 0 || number > 65535 || strings.ContainsAny(port, "+-") {
			return false
		}
		port = strconv.Itoa(number)
	}
	u.Port = port
	return setHost(u, host)
}

func setHost(u *webURL, host string) bool {
	if u.Port == specialPorts[u.Scheme] {
		u.Port = ""
	}
	if inner, bracketed := strings.CutPrefix(host, "["); bracketed {
		inner, closed := strings.CutSuffix(inner, "]")
		address, err := netip.ParseAddr(inner)
		u.Host = strings.ToLower(host)
		return closed && err == nil && address.Is6() && address.Zone() == ""
	}
	if !u.special() {
		u.Host = encodeBytes(host, "")
		return !strings.ContainsAny(host, " #/:<>?@[\\]^|")
	}
	ascii, err := idna.Lookup.ToASCII(host)
	if err != nil || strings.ContainsAny(ascii, " #%/:<>?@[\\]^|") || ascii == "" && u.Scheme != "file" {
		return false
	}
	u.Host = strings.ToLower(ascii)
	return true
}

func cleanPath(u *webURL, raw string) string {
	if u.Opaque {
		return encodeBytes(raw, "")
	}
	special := u.special()
	if special {
		raw = strings.ReplaceAll(raw, "\\", "/")
	}
	if raw == "" {
		if special {
			return "/"
		}
		return ""
	}
	segments := strings.Split(raw, "/")[1:]
	kept := make([]string, 0, len(segments))
	for index, segment := range segments {
		dots := strings.ToLower(segment)
		last := index == len(segments)-1
		switch dots {
		case ".", "%2e":
			if last {
				kept = append(kept, "")
			}
		case "..", ".%2e", "%2e.", "%2e%2e":
			if len(kept) > 0 {
				kept = kept[:len(kept)-1]
			}
			if last {
				kept = append(kept, "")
			}
		default:
			kept = append(kept, encodeBytes(segment, pathSet))
		}
	}
	return "/" + strings.Join(kept, "/")
}

func encodedQuery(u *webURL, query *string) *string {
	if query == nil {
		return nil
	}
	set := querySet
	if u.special() {
		set += specialSet
	}
	encoded := encodeBytes(*query, set)
	return &encoded
}

func encodedFragment(fragment *string) *string {
	if fragment == nil {
		return nil
	}
	encoded := encodeBytes(*fragment, fragmentSet)
	return &encoded
}

func isSlash(character byte, special bool) bool {
	return character == '/' || special && character == '\\'
}

func startsWithSlashes(text string, special bool) bool {
	return len(text) >= 2 && isSlash(text[0], special) && isSlash(text[1], special)
}

func authorityAndPath(body string, special bool) (authority, path string) {
	for index := 0; index < len(body); index++ {
		if isSlash(body[index], special) {
			return body[:index], body[index:]
		}
	}
	return body, ""
}

func absoluteURL(scheme, rest string) (*webURL, bool) {
	u := &webURL{Scheme: scheme}
	special := u.special()
	body, query, fragment := splitTail(rest)
	switch {
	case special && scheme != "file":
		authority, path := authorityAndPath(strings.TrimLeft(body, "/\\"), true)
		u.Path = cleanPath(u, path)
		if !parseAuthority(u, authority) {
			return nil, false
		}
	case special:
		u.HasHost = true
		if startsWithSlashes(body, true) {
			authority, path := authorityAndPath(body[2:], true)
			body = path
			if !parseAuthority(u, authority) {
				return nil, false
			}
		}
		u.Path = cleanPath(u, "/"+strings.TrimLeft(body, "/\\"))
	case startsWithSlashes(body, false):
		authority, path := authorityAndPath(body[2:], false)
		u.Path = cleanPath(u, path)
		if !parseAuthority(u, authority) {
			return nil, false
		}
	case strings.HasPrefix(body, "/"):
		u.Path = cleanPath(u, body)
	default:
		u.Opaque = true
		u.Path = cleanPath(u, body)
	}
	u.Query, u.Fragment = encodedQuery(u, query), encodedFragment(fragment)
	return u, true
}

func relativeURL(input string, base *webURL) (*webURL, bool) {
	if base.Opaque && !strings.HasPrefix(input, "#") {
		return nil, false
	}
	special := base.special()
	if special && strings.HasPrefix(input, "\\\\") || strings.HasPrefix(input, "//") {
		return absoluteURL(base.Scheme, input)
	}
	body, query, fragment := splitTail(input)
	resolved := *base
	resolved.Fragment = encodedFragment(fragment)
	switch {
	case body == "" && query == nil:
		if fragment == nil {
			resolved.Fragment = nil
		}
		return &resolved, true
	case body == "":
		resolved.Query = encodedQuery(&resolved, query)
		return &resolved, true
	case strings.HasPrefix(body, "/") || special && strings.HasPrefix(body, "\\"):
		resolved.Path = cleanPath(&resolved, body)
	default:
		directory := base.Path[:strings.LastIndexByte(base.Path, '/')+1]
		resolved.Path = cleanPath(&resolved, directory+body)
	}
	resolved.Query = encodedQuery(&resolved, query)
	return &resolved, true
}

func parseWebURL(input, base string) (*webURL, bool) {
	input = trimmedInput(input)
	if scheme, rest, found := schemeOf(input); found {
		if parsed, ok := absoluteURL(scheme, rest); ok {
			return parsed, true
		}
		return nil, false
	}
	if base == "" {
		return nil, false
	}
	parent, ok := parseWebURL(base, "")
	if !ok {
		return nil, false
	}
	return relativeURL(input, parent)
}

func (u *webURL) parts() webURLParts {
	host := u.Host
	if u.Port != "" {
		host += ":" + u.Port
	}
	var href strings.Builder
	href.WriteString(u.Scheme + ":")
	if u.HasHost {
		href.WriteString("//")
		if u.User != "" || u.Password != "" {
			href.WriteString(u.User)
			if u.Password != "" {
				href.WriteString(":" + u.Password)
			}
			href.WriteString("@")
		}
		href.WriteString(host)
	}
	href.WriteString(u.Path)
	parts := webURLParts{Protocol: u.Scheme + ":", Username: u.User, Password: u.Password, Host: host, Hostname: u.Host, Port: u.Port, Pathname: u.Path, Origin: "null"}
	if u.Query != nil {
		href.WriteString("?" + *u.Query)
		if *u.Query != "" {
			parts.Search = "?" + *u.Query
		}
	}
	if u.Fragment != nil {
		href.WriteString("#" + *u.Fragment)
		if *u.Fragment != "" {
			parts.Hash = "#" + *u.Fragment
		}
	}
	parts.Href = href.String()
	if u.special() && u.Scheme != "file" {
		parts.Origin = u.Scheme + "://" + host
	}
	return parts
}

func webURLJSON(input, base string) string {
	parsed, ok := parseWebURL(input, base)
	if !ok {
		return ""
	}
	encoded, err := json.Marshal(parsed.parts())
	if err != nil {
		return ""
	}
	return string(encoded)
}
