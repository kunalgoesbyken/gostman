package engine

import (
	"net/http"
	"strings"
)

const (
	maxSentText  = 64 << 10
	maxSentValue = 1 << 10
)

type sentBudget struct {
	used    int
	omitted int
}

func (b *sentBudget) admits(size int) bool {
	if b.used+size > maxSentText {
		b.omitted++
		return false
	}
	b.used += size
	return true
}

func sentRequestOf(prepared Prepared, outgoing *http.Request, r Request) *SentRequest {
	sent := &SentRequest{Method: prepared.Method, URL: prepared.URL, Auth: r.Auth.Type, BodyType: r.BodyType, File: prepared.File}
	budget := &sentBudget{}
	for _, header := range sentHeaders(prepared, outgoing) {
		if budget.admits(len(header.Key) + len(header.Value)) {
			sent.Headers = append(sent.Headers, header)
		}
	}
	for _, part := range prepared.Parts {
		described := sentPartOf(part)
		if budget.admits(len(described.Name) + len(described.Value) + len(described.FileName) + len(described.ContentType)) {
			sent.Parts = append(sent.Parts, described)
		}
	}
	sent.Omitted = budget.omitted
	contentType := outgoing.Header.Get(HeaderContentType)
	switch {
	case len(prepared.Parts) > 0:
	case prepared.File != "":
		sent.Body = &SentBody{BodyEncoding: EncodingBase64, ContentType: MediaType(contentType, nil), Size: bodySizeOf(prepared)}
	default:
		sent.Body = sentBodyWithin(prepared.body, contentType, maxSentText)
		if sent.Body != nil && sent.Body.BodyEncoding == EncodingBase64 {
			sent.Body.Body = ""
		}
	}
	return sent
}

func sentHeaders(prepared Prepared, outgoing *http.Request) []TimelineHeader {
	headers := make([]TimelineHeader, 0, len(prepared.Headers)+1)
	hasAgent := false
	for _, header := range prepared.Headers {
		hasAgent = hasAgent || strings.EqualFold(header.Key, headerUserAgent)
		headers = append(headers, hiddenHeader(header.Key, header.Value, false))
	}
	if agent := outgoing.Header.Get(headerUserAgent); agent != "" && !hasAgent {
		headers = append(headers, TimelineHeader{Key: headerUserAgent, Value: agent})
	}
	return headers
}

func sentPartOf(part PreparedPart) SentPart {
	described := SentPart{Name: part.Name, ContentType: part.ContentType, Size: part.Size}
	if part.File != nil {
		described.FileName = *part.File
	} else if len(part.Value) <= maxSentValue {
		described.Value = part.Value
	}
	return described
}

func bodySizeOf(prepared Prepared) int64 {
	if prepared.stream != nil {
		return prepared.stream.size()
	}
	return int64(len(prepared.body))
}
