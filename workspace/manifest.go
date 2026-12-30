package workspace

import (
	"bytes"

	"go.yaml.in/yaml/v3"
)

type manifestContent struct {
	Settings    Settings
	Variables   string
	Meta        string
	SharedOrder bool
}

func readManifestContent(root *yaml.Node) (manifestContent, error) {
	settings, _ := readManifestSettings(root)
	return manifestContent{Settings: settings, Variables: manifestObjectOf(root, variablesKey), Meta: manifestObjectOf(root, variablesMetaKey), SharedOrder: sharedOrderOf(root)}, nil
}

func (w *Workspace) updateManifest(change func(builder nodeBuilder, root *yaml.Node) error) error {
	content, err := w.disk.read(ManifestName)
	if err != nil {
		return err
	}
	if _, err := parseDocument(content); err != nil {
		return err
	}
	var failure error
	build := func(builder nodeBuilder) *yaml.Node {
		root, _ := parseDocument(content)
		if err := change(builder, root); err != nil && failure == nil {
			failure = err
		}
		return root
	}
	encoded, err := encodeOver(content, build, readManifestContent)
	if failure != nil {
		return failure
	}
	if err != nil {
		return err
	}
	if bytes.Equal(encoded, content) || sameManifest(content, encoded) {
		return nil
	}
	return w.disk.write(ManifestName, encoded)
}

func sameManifest(first, second []byte) bool {
	before, err := parseDocument(first)
	if err != nil {
		return false
	}
	after, err := parseDocument(second)
	if err != nil {
		return false
	}
	previous, _ := readManifestContent(before)
	next, _ := readManifestContent(after)
	return strictModel(previous, next)
}
