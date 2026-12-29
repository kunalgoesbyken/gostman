package importer

import (
	"reflect"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

func inheritedCollection(collection workspace.Collection, inherit func(workspace.Request, []engine.Layer) workspace.Request) (workspace.Collection, int) {
	layersOf := folderLayers(collection)
	requests := make([]workspace.Request, len(collection.Requests))
	changed := 0
	for index, request := range collection.Requests {
		requests[index] = inherit(request, layersOf(request.FolderId))
		if requests[index].Headers != request.Headers || !reflect.DeepEqual(requests[index].Auth, request.Auth) {
			changed++
		}
	}
	collection.Requests = requests
	return collection, changed
}

func withInheritedHeaders(request workspace.Request, layers []engine.Layer) workspace.Request {
	if headers, _, err := engine.Inherit(request.Headers, request.Auth, layers); err == nil {
		request.Headers = headers
	}
	return request
}
