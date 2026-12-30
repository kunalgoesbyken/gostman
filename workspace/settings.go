package workspace

import (
	"github.com/kunalgoesbyken/gostman/engine"
	"go.yaml.in/yaml/v3"
)

var settingsKeys = []string{"description", "headers", "auth", "preScript", "postScript", "assertions", "scriptTimeoutMs", "notes", "grpcImportRoots", "grpcUploadedProtos", "grpcUploadedAt", "conditions", "proxy"}

func (b nodeBuilder) settings(root *yaml.Node, settings Settings, extras requestExtras) {
	setField(root, "description", b.text(settings.Description))
	setField(root, "headers", b.pairs(settings.Headers))
	setField(root, "auth", b.settingsAuth(settings.Auth, extras))
	setField(root, "preScript", b.text(settings.PreScript))
	setField(root, "postScript", b.text(settings.PostScript))
	setField(root, "assertions", b.rows(settings.Assertions))
	setField(root, "scriptTimeoutMs", integerNode(settings.ScriptTimeoutMs))
	setField(root, "notes", b.jsonText(settings.Notes))
	setField(root, "grpcImportRoots", b.text(settings.GrpcImportRoots))
	setField(root, "grpcUploadedProtos", b.text(settings.GrpcUploadedProtos))
	setField(root, "grpcUploadedAt", b.text(settings.GrpcUploadedAt))
	setField(root, "conditions", b.conditions(settings.Conditions))
	setField(root, "proxy", b.proxy(settings.Proxy))
}

func (b nodeBuilder) settingsAuth(auth engine.Auth, extras requestExtras) *yaml.Node {
	if auth == (engine.Auth{}) {
		return nil
	}
	return b.auth(auth, extras)
}

func readSettings(fields *fieldReader, extras *requestExtras, failure *error) Settings {
	return Settings{
		Description:        fields.text("description"),
		Headers:            fields.pairs("headers"),
		Auth:               readAuth(fields.fields["auth"], extras, failure),
		PreScript:          fields.text("preScript"),
		PostScript:         fields.text("postScript"),
		Assertions:         fields.jsonText("assertions", false, withEnabledDefaults),
		ScriptTimeoutMs:    fields.integer("scriptTimeoutMs"),
		Notes:              fields.jsonText("notes", false, unchanged),
		GrpcImportRoots:    fields.text("grpcImportRoots"),
		GrpcUploadedProtos: fields.text("grpcUploadedProtos"),
		GrpcUploadedAt:     fields.text("grpcUploadedAt"),
		Conditions:         readConditions(fields.fields["conditions"], failure),
		Proxy:              readProxy(fields.fields["proxy"], failure),
	}
}

func (b nodeBuilder) withSettings(manifest *yaml.Node, settings Settings) *yaml.Node {
	for _, key := range settingsKeys {
		withoutKey(manifest, key)
	}
	b.settings(manifest, settings, requestExtras{})
	return manifest
}

func readManifestSettings(manifest *yaml.Node) (Settings, error) {
	var failure error
	var extras requestExtras
	fields := readFields(manifest, settingsKeys, &failure)
	return readSettings(fields, &extras, &failure), failure
}

func (w *Workspace) Settings() Settings {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.manifestSettings()
}

func (w *Workspace) manifestSettings() Settings {
	root, err := w.readManifest()
	if err != nil {
		return Settings{Headers: emptyObject}
	}
	settings, err := readManifestSettings(root)
	if err != nil {
		return Settings{Headers: emptyObject}
	}
	return settings
}

func (w *Workspace) SaveSettings(settings Settings) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.updateManifest(func(builder nodeBuilder, root *yaml.Node) error {
		builder.withSettings(root, settings)
		return nil
	})
}
