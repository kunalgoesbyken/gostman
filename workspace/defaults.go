package workspace

import "net/http"

//go:generate go run ./codegen

func DefaultRequest() Request {
	request := BlankRequest("")
	request.Method = http.MethodGet
	request.Tags = []string{}
	request.Headers = emptyObject
	request.QueryParams = emptyObject
	request.GraphqlVariables = emptyObject
	request.Vars = emptyObject
	return request
}
