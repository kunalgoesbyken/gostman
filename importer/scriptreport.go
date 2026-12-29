package importer

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	shownNotes         = 5
	maxScriptNotes     = 100
	stagePre           = "pre-request script"
	stagePost          = "test script"
	stageAfter         = "post-response script"
	labelCollection    = "collection %q"
	labelFolder        = "folder %q"
	labelRequest       = "request %q"
	labelOuterSettings = "Settings for all collections"
)

type scriptTally struct {
	translated int
	failed     int
	reported   int
	checks     int
}

type peelKind int

const (
	peelNone peelKind = iota
	peelHeader
	peelRestore
)

func peeler(d *dialect, kind peelKind) scriptPeel {
	target := exportedTarget(d)
	switch kind {
	case peelHeader:
		return func(_ context.Context, source string) (string, []extractor, []assertion) {
			source, _ = withoutExportHeader(target, source)
			return source, nil, nil
		}
	case peelRestore:
		return func(ctx context.Context, source string) (string, []extractor, []assertion) {
			source, _ = withoutExportHeader(target, source)
			checkBudget(ctx)
			source, rules := withoutExtractLines(target, source)
			checkBudget(ctx)
			source, rows := withoutCheckTests(ctx, target, source)
			return source, rules, rows
		}
	}
	return nil
}

func (c *collector) translateScript(d *dialect, label locales.Message, stage, source string) string {
	return c.translatedScript(d, label, stage, source, peelHeader).text
}

func (c *collector) translateAfterScript(d *dialect, label locales.Message, stage, source string) (string, []extractor, []assertion) {
	translation := c.translatedScript(d, label, stage, source, peelRestore)
	return translation.text, translation.rules, translation.rows
}

func (c *collector) translateStripped(d *dialect, label locales.Message, stage, source string) string {
	return c.translatedScript(d, label, stage, source, peelNone).text
}

func (c *collector) translatedScript(d *dialect, label locales.Message, stage, source string, peel peelKind) scriptTranslation {
	if strings.TrimSpace(source) == "" {
		return scriptTranslation{text: source}
	}
	translation := c.translated(d, source, peel)
	c.scripts.translated += translation.translated
	c.scripts.failed += translation.failed
	c.reportNotes(d, label, stage, translation.notes)
	c.rememberHosts(label, translation.hosts)
	return translation
}

type scriptHost struct {
	host   string
	places []string
}

func (c *collector) rememberHosts(label locales.Message, hosts []string) {
	for _, host := range hosts {
		index := slices.IndexFunc(c.scriptHosts, func(known scriptHost) bool { return known.host == host })
		if index < 0 {
			c.scriptHosts = append(c.scriptHosts, scriptHost{host: host})
			index = len(c.scriptHosts) - 1
		}
		c.scriptHosts[index].places = appendUnique(c.scriptHosts[index].places, label.String())
	}
}

func (c *collector) noteScriptHosts() {
	if len(c.scriptHosts) == 0 {
		return
	}
	collection, err := c.Result.Collection()
	if err != nil {
		return
	}
	known := strings.ToLower(collectionAddressText(collection))
	for _, called := range c.scriptHosts {
		if !loopback.IsName(called.host) && !strings.Contains(known, called.host) {
			c.warn(RemarkScripts, locales.New(locales.ImporterScriptSendHost, locales.Params{"host": called.host, "names": locales.Unit(called.places)}))
		}
	}
}

func collectionAddressText(collection workspace.Collection) string {
	texts := collectionVariableSources(collection)
	for _, folder := range collection.Folders {
		texts = append(texts, folder.CollectionVariables)
	}
	for _, request := range collection.Requests {
		texts = append(texts, request.URL, request.Auth.OAuth2.TokenURL, request.Auth.OAuth2.AuthURL)
	}
	return strings.Join(texts, "\n")
}

type translationKey struct {
	dialect *dialect
	source  string
	peel    peelKind
}

func (c *collector) translated(d *dialect, source string, peel peelKind) scriptTranslation {
	key := translationKey{dialect: d, source: source, peel: peel}
	if held, ok := c.translations[key]; ok {
		return held
	}
	if c.overBudget() {
		return scriptTranslation{text: source}
	}
	defer c.charge(time.Now())
	translation := translatePeeled(d, source, peeler(d, peel))
	translation.rules, translation.rows = slices.Clip(translation.rules), slices.Clip(translation.rows)
	if c.translations == nil {
		c.translations = map[translationKey]scriptTranslation{}
	}
	c.translations[key] = translation
	return translation
}

func (c *collector) overBudget() bool {
	if c.scriptTime < importBudget {
		return false
	}
	if !c.budgetSaid {
		c.budgetSaid = true
		c.warn(RemarkScripts, locales.New(locales.ImporterScriptBudget, locales.Params{"seconds": int(importBudget / time.Second)}))
	}
	return true
}

func (c *collector) charge(since time.Time) {
	c.scriptTime += time.Since(since)
}

func stageName(listen string) string {
	if listen == listenPreRequest {
		return stagePre
	}
	return stagePost
}

func placeLabel(kind, name string) locales.Message {
	code := locales.ImporterPlaceRequest
	switch kind {
	case labelCollection:
		code = locales.ImporterPlaceCollection
	case labelFolder:
		code = locales.ImporterPlaceFolder
	}
	return locales.New(code, locales.Params{"name": name})
}

func stageMessage(stage string) any {
	switch stage {
	case stagePre:
		return locales.New(locales.ImporterStagePre, nil)
	case stagePost:
		return locales.New(locales.ImporterStageTest, nil)
	case stageAfter:
		return locales.New(locales.ImporterStageAfter, nil)
	case stageChecks:
		return locales.New(locales.ImporterStageChecks, nil)
	}
	return stage
}

func (n scriptNote) param() any {
	if n.said != nil {
		return *n.said
	}
	return n.text
}

func (c *collector) reportNotes(d *dialect, label locales.Message, stage string, notes []scriptNote) {
	for index, note := range notes {
		if index == shownNotes {
			c.warn(RemarkScripts, locales.New(locales.ImporterScriptMore, locales.Params{"tool": d.name, "label": label, "stage": stageMessage(stage), "count": len(notes) - shownNotes}))
			return
		}
		if c.scripts.reported >= maxScriptNotes {
			return
		}
		c.scripts.reported++
		c.warn(RemarkScripts, locales.New(locales.ImporterScriptLine, locales.Params{"tool": d.name, "label": label, "stage": stageMessage(stage), "line": note.line, "note": note.param()}))
	}
}

func (c *collector) summarizeScripts(d *dialect, name string) {
	tally := c.scripts
	c.scripts.translated, c.scripts.failed, c.scripts.checks = 0, 0, 0
	if tally.checks > 0 && !c.inPlace {
		c.note(RemarkScripts, locales.New(locales.ImporterScriptChecks, locales.Params{"count": tally.checks, "name": name}))
	}
	if tally.translated+tally.failed == 0 || (c.inPlace && tally.failed == 0) {
		return
	}
	if tally.failed == 0 {
		c.note(RemarkScripts, locales.New(locales.ImporterScriptRewritten, locales.Params{"tool": d.name, "name": name, "count": tally.translated, "api": d.api}))
		return
	}
	if tally.translated == 0 {
		c.warn(RemarkScripts, locales.New(locales.ImporterScriptLeft, locales.Params{"tool": d.name, "name": name, "count": tally.failed, "api": d.api}))
		return
	}
	c.warn(RemarkScripts, locales.New(locales.ImporterScriptTotals, locales.Params{"tool": d.name, "name": name, "count": tally.translated, "api": d.api, "failed": tally.failed}))
}
