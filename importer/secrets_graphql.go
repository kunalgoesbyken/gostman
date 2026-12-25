package importer

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/redact"
)

const (
	graphqlBlock    = `"""`
	graphqlComment  = '#'
	graphqlQuote    = '"'
	graphqlEscape   = '\\'
	graphqlPunct    = "!$&()@[]{|}:="
	graphqlColon    = ':'
	graphqlAssign   = '='
	graphqlSpace    = " \t\r\n,"
	kindString      = 's'
	kindBlock       = 'b'
	kindName        = 'n'
	kindOther       = 'o'
	graphqlLineEnds = "\r\n"
)

type graphqlToken struct {
	kind  byte
	start int
	end   int
}

type graphqlFrame struct {
	trail redact.Trail
	key   string
	keyed bool
	list  bool
}

func isGraphqlName(symbol byte) bool {
	return symbol == '_' || (symbol >= '0' && symbol <= '9') || (symbol >= 'a' && symbol <= 'z') || (symbol >= 'A' && symbol <= 'Z')
}

func isGraphqlSpace(symbol byte) bool {
	return strings.IndexByte(graphqlSpace, symbol) >= 0
}

func graphqlStringEnd(source string, at int) int {
	for at++; at < len(source); at++ {
		switch source[at] {
		case graphqlEscape:
			at++
		case graphqlQuote:
			return at + 1
		case '\n', '\r':
			return -1
		}
	}
	return -1
}

func graphqlBlockEnd(source string, at int) int {
	for at += len(graphqlBlock); at < len(source); at++ {
		switch {
		case source[at] == graphqlEscape && strings.HasPrefix(source[at+1:], graphqlBlock):
			at += len(graphqlBlock)
		case strings.HasPrefix(source[at:], graphqlBlock):
			return at + len(graphqlBlock)
		}
	}
	return -1
}

func graphqlTokens(source string) ([]graphqlToken, bool) {
	var tokens []graphqlToken
	for at := 0; at < len(source); {
		symbol := source[at]
		switch {
		case isGraphqlSpace(symbol):
			at++
		case symbol == graphqlComment:
			if end := strings.IndexAny(source[at:], graphqlLineEnds); end >= 0 {
				at += end
			} else {
				at = len(source)
			}
		case strings.HasPrefix(source[at:], graphqlBlock):
			end := graphqlBlockEnd(source, at)
			if end < 0 {
				return nil, false
			}
			tokens = append(tokens, graphqlToken{kindBlock, at, end})
			at = end
		case symbol == graphqlQuote:
			end := graphqlStringEnd(source, at)
			if end < 0 {
				return nil, false
			}
			tokens = append(tokens, graphqlToken{kindString, at, end})
			at = end
		case strings.IndexByte(graphqlPunct, symbol) >= 0:
			tokens = append(tokens, graphqlToken{symbol, at, at + 1})
			at++
		default:
			end := at
			for end < len(source) && !isGraphqlSpace(source[end]) && strings.IndexByte(graphqlPunct, source[end]) < 0 && source[end] != graphqlQuote && source[end] != graphqlComment {
				end++
			}
			kind := byte(kindOther)
			if isGraphqlName(symbol) && !(symbol >= '0' && symbol <= '9') {
				kind = kindName
			}
			tokens = append(tokens, graphqlToken{kind, at, end})
			at = end
		}
	}
	return tokens, true
}

func (f graphqlFrame) child(opensObject bool) graphqlFrame {
	return graphqlFrame{trail: f.trail.Into(f.key), keyed: opensObject}
}

func (r *redactor) graphql(source string) (string, bool) {
	tokens, ok := graphqlTokens(source)
	if !ok {
		return source, false
	}
	frames := []graphqlFrame{{}}
	var rewritten strings.Builder
	copied := 0
	var previous byte
	for index, token := range tokens {
		top := &frames[len(frames)-1]
		switch token.kind {
		case kindName:
			if top.keyed && index+1 < len(tokens) && tokens[index+1].kind == graphqlColon {
				top.key = source[token.start:token.end]
			}
		case '(':
			frames = append(frames, graphqlFrame{keyed: true})
		case '{':
			isValue := previous == graphqlColon || previous == graphqlAssign || top.list
			if isValue {
				frames = append(frames, top.child(true))
			} else {
				frames = append(frames, graphqlFrame{})
			}
		case '[':
			frames = append(frames, graphqlFrame{trail: top.trail, key: top.key, list: true})
		case ')', '}', ']':
			if len(frames) > 1 {
				frames = frames[:len(frames)-1]
			}
		case kindString, kindBlock:
			quote := 1
			if token.kind == kindBlock {
				quote = len(graphqlBlock)
			}
			start, end := token.start+quote, token.end-quote
			value := source[start:end]
			if label, hides := top.trail.Label(top.key, value, false); top.key != "" && hides {
				if replaced := r.value(label, value); replaced != value {
					rewritten.WriteString(source[copied:start])
					rewritten.WriteString(replaced)
					copied = end
				}
			}
		}
		previous = token.kind
	}
	if copied == 0 {
		return source, true
	}
	return rewritten.String() + source[copied:], true
}
