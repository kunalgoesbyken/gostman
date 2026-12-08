package workspace

import (
	"fmt"
	"slices"
)

type LinkProblem struct {
	Id      string `json:"id"`
	Name    string `json:"name"`
	Message string `json:"message"`
}

func (r Request) IsLink() bool {
	return r.LinkedTo != ""
}

func (r Request) throughLink(link Request) Request {
	r.Id, r.Name, r.FolderId, r.SortOrder, r.Timestamp, r.LinkedTo = link.Id, link.Name, link.FolderId, link.SortOrder, link.Timestamp, ""
	return r
}

func requestsById(requests []Request) map[string]Request {
	byId := make(map[string]Request, len(requests))
	for _, request := range requests {
		byId[request.Id] = request
	}
	return byId
}

func linkProblem(link Request, source Request, found bool) string {
	switch {
	case link.LinkedTo == link.Id:
		return fmt.Sprintf("Link %q points at itself.", link.Name)
	case !found:
		return fmt.Sprintf("Link %q points at the request %q, which does not exist.", link.Name, link.LinkedTo)
	case source.IsLink():
		return fmt.Sprintf("Link %q points at %q, which is itself a link. Point it at the real request.", link.Name, source.Name)
	}
	return ""
}

func sourceOf(link Request, byId map[string]Request) (Request, string) {
	source, found := byId[link.LinkedTo]
	if message := linkProblem(link, source, found); message != "" {
		return Request{}, message
	}
	return source, ""
}

func ResolveLinks(requests []Request) ([]Request, []LinkProblem) {
	if !slices.ContainsFunc(requests, Request.IsLink) {
		return requests, nil
	}
	byId := requestsById(requests)
	resolved := make([]Request, 0, len(requests))
	var problems []LinkProblem
	for _, request := range requests {
		if !request.IsLink() {
			resolved = append(resolved, request)
			continue
		}
		source, message := sourceOf(request, byId)
		if message != "" {
			problems = append(problems, LinkProblem{Id: request.Id, Name: request.Name, Message: message})
			continue
		}
		resolved = append(resolved, source.throughLink(request))
	}
	return resolved, problems
}

func ResolvedRequest(requests []Request, request Request) Request {
	if !request.IsLink() {
		return request
	}
	source, message := sourceOf(request, requestsById(requests))
	if message != "" {
		return request
	}
	return source.throughLink(request)
}
