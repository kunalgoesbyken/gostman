package workspace

import (
	"bytes"
	"fmt"
	"reflect"

	"go.yaml.in/yaml/v3"
)

func reconcile[T any](seen, incoming, stored T) T {
	merged := incoming
	settle(reflect.ValueOf(&seen).Elem(), reflect.ValueOf(&incoming).Elem(), reflect.ValueOf(&stored).Elem(), reflect.ValueOf(&merged).Elem())
	return merged
}

func settle(seen, incoming, stored, merged reflect.Value) {
	for index := range merged.NumField() {
		field := merged.Type().Field(index)
		switch {
		case !field.IsExported():
		case field.Type.Kind() == reflect.Struct:
			settle(seen.Field(index), incoming.Field(index), stored.Field(index), merged.Field(index))
		case sameValue(incoming.Field(index), seen.Field(index), generatedJSON[field.Name]):
			merged.Field(index).Set(stored.Field(index))
		}
	}
}

func unreadable(relative string) error {
	return fmt.Errorf("%s could not be read, so it was left unchanged; fix or delete it first", relative)
}

func storedOver[T any](previous []byte, relative string, read func(*yaml.Node) (T, error)) (stored T, found bool, err error) {
	if len(bytes.TrimSpace(previous)) == 0 {
		return stored, false, nil
	}
	if stored, err = decodeFile(previous, nil, read); err != nil {
		return stored, false, unreadable(relative)
	}
	return stored, true, nil
}

func isOtherItem(stored, incoming string) bool {
	return stored != "" && stored != incoming
}

func settleRequest(seen, incoming requestContent, previous []byte, relative string, isInPlace bool) (requestContent, error) {
	stored, found, err := storedOver(previous, relative, readRequestContent)
	if !found || isOtherItem(stored.request.Id, incoming.request.Id) {
		return incoming, err
	}
	stored.request.Id, stored.request.FolderId = incoming.request.Id, incoming.request.FolderId
	if stored.request.Name == "" {
		stored.request.Name = stemOf(relative)
	}
	merged := requestContent{request: reconcile(seen.request, incoming.request, stored.request), order: incoming.order}
	if isInPlace && stored.order > 0 && incoming.order == seen.order {
		merged.order = stored.order
	}
	return merged, nil
}

func settleFolder(seen, incoming folderContent, previous []byte, relative string) (folderContent, error) {
	stored, found, err := storedOver(previous, relative, readFolderContent)
	if !found || isOtherItem(stored.folder.Id, incoming.folder.Id) {
		return incoming, err
	}
	stored.folder.Id = incoming.folder.Id
	if stored.folder.Name == "" {
		stored.folder.Name = incoming.folder.Name
	}
	merged := folderContent{folder: reconcile(seen.folder, incoming.folder, stored.folder), order: incoming.order}
	if stored.order > 0 && incoming.order == seen.order {
		merged.order = stored.order
	}
	return merged, nil
}

func settleEnvironment(seen, incoming Environment, order int64, previous []byte, relative string) (Environment, int64, error) {
	stored, found, err := storedOver(previous, relative, readEnvironmentContent)
	if !found || isOtherItem(stored.environment.Id, incoming.Id) {
		return incoming, order, err
	}
	stored.environment.Id = incoming.Id
	if stored.environment.Name == "" {
		stored.environment.Name = incoming.Name
	}
	if stored.order > 0 {
		order = stored.order
	}
	return reconcile(seen, incoming, stored.environment), order, nil
}
