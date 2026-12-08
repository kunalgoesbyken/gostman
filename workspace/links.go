package workspace

import (
	"slices"

	"github.com/kunalgoesbyken/gostman/locales"
)

type LinkProblem struct {
	Id      string          `json:"id"`
	Name    string          `json:"name"`
	Message locales.Message `json:"message"`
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

func linkProblem(link Request, source Request, found bool) *locales.Message {
	var problem locales.Message
	switch {
	case link.LinkedTo == link.Id:
		problem = locales.New(locales.ImporterLinkSelf, locales.Params{"name": link.Name})
	case !found:
		problem = locales.New(locales.ImporterLinkMissing, locales.Params{"name": link.Name, "id": link.LinkedTo})
	case source.IsLink():
		problem = locales.New(locales.ImporterLinkChained, locales.Params{"name": link.Name, "source": source.Name})
	default:
		return nil
	}
	return &problem
}

func sourceOf(link Request, byId map[string]Request) (Request, *locales.Message) {
	source, found := byId[link.LinkedTo]
	if problem := linkProblem(link, source, found); problem != nil {
		return Request{}, problem
	}
	return source, nil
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
		source, problem := sourceOf(request, byId)
		if problem != nil {
			problems = append(problems, LinkProblem{Id: request.Id, Name: request.Name, Message: *problem})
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
	source, problem := sourceOf(request, requestsById(requests))
	if problem != nil {
		return request
	}
	return source.throughLink(request)
}
