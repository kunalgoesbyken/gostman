package importer

import "strings"

const (
	xmlSelfClose     = "/>"
	xmlTagOpen       = "<"
	xmlCommentOpen   = "<!--"
	xmlCommentClose  = "-->"
	xmlNamespaceName = "xmlns"
	xmlPrefixMark    = ":"
	xmlAttributeMark = "="
	xmlQuotes        = `"'`
	xmlSpaces        = " \t\r\n"
	xmlNameEnds      = xmlSpaces + "=/>"
)

type attributeSpan struct {
	name  string
	start int
	end   int
	bare  bool
}

func isXMLSpace(symbol byte) bool {
	return strings.IndexByte(xmlSpaces, symbol) >= 0
}

func skipSpace(text string, at int) int {
	for at < len(text) && isXMLSpace(text[at]) {
		at++
	}
	return at
}

func attributeSpans(tag string) []attributeSpan {
	var spans []attributeSpan
	at := strings.IndexAny(tag, xmlSpaces)
	if at < 0 {
		return nil
	}
	for at < len(tag) {
		at = skipSpace(tag, at)
		nameStart := at
		for at < len(tag) && !strings.ContainsRune(xmlNameEnds, rune(tag[at])) {
			at++
		}
		name := tag[nameStart:at]
		if name == "" {
			at++
			continue
		}
		at = skipSpace(tag, at)
		if at >= len(tag) || !strings.HasPrefix(tag[at:], xmlAttributeMark) {
			continue
		}
		at = skipSpace(tag, at+len(xmlAttributeMark))
		if at < len(tag) && strings.ContainsRune(xmlQuotes, rune(tag[at])) {
			closing := strings.IndexByte(tag[at+1:], tag[at])
			if closing < 0 {
				return spans
			}
			spans = append(spans, attributeSpan{name: name, start: at + 1, end: at + 1 + closing})
			at += closing + 2
			continue
		}
		valueStart := at
		for at < len(tag) && !isXMLSpace(tag[at]) && tag[at] != '>' && !strings.HasPrefix(tag[at:], xmlSelfClose) {
			at++
		}
		spans = append(spans, attributeSpan{name: name, start: valueStart, end: at, bare: true})
	}
	return spans
}

func isNamespaceDeclaration(name string) bool {
	return name == xmlNamespaceName || strings.HasPrefix(name, xmlNamespaceName+xmlPrefixMark)
}

func (r *redactor) attributes(tag string) string {
	var rewritten strings.Builder
	copied := 0
	for _, attribute := range attributeSpans(tag) {
		if isNamespaceDeclaration(attribute.name) {
			continue
		}
		local := attribute.name[strings.LastIndex(attribute.name, xmlPrefixMark)+len(xmlPrefixMark):]
		hidden, isHidden := r.hidden(local, tag[attribute.start:attribute.end])
		if !isHidden {
			continue
		}
		if attribute.bare {
			hidden = `"` + hidden + `"`
		}
		rewritten.WriteString(tag[copied:attribute.start])
		rewritten.WriteString(hidden)
		copied = attribute.end
	}
	if copied == 0 {
		return tag
	}
	return rewritten.String() + tag[copied:]
}
