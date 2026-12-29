package workspace

func ParseRequest(content []byte) (Request, error) {
	document, err := decodeFile(content, nil, readRequestFile)
	if err != nil {
		return Request{}, err
	}
	document.request.SortOrder = document.order
	return document.request, nil
}

func EncodeRequest(request Request) ([]byte, error) {
	return encodeRequest(nil, requestDocument{request: request, order: request.SortOrder})
}

func ParseFolder(content []byte) (Folder, error) {
	document, err := decodeFile(content, nil, readFolder)
	if err != nil {
		return Folder{}, err
	}
	document.folder.SortOrder = document.order
	return document.folder, nil
}

func EncodeFolder(folder Folder) ([]byte, error) {
	return encodeFolder(nil, folderDocument{folderContent: folderContent{folder: folder, order: folder.SortOrder}})
}

func ParseEnvironment(content []byte) (Environment, error) {
	document, err := decodeFile(content, nil, readEnvironment)
	if err != nil {
		return Environment{}, err
	}
	return document.environment, nil
}

func EncodeEnvironment(environment Environment) ([]byte, error) {
	return encodeEnvironment(nil, environmentDocument{environmentContent: environmentContent{environment: environment}})
}
