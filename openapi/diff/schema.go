package diff

import (
	"context"
	"fmt"
	"math/big"
	"slices"
	"sort"
	"strings"

	"github.com/kunalgoesbyken/gostman/jsonvalue"
	"github.com/kunalgoesbyken/gostman/locales"
	"github.com/kunalgoesbyken/gostman/openapi"
)

const (
	maxSchemaDepth = 32
	maxVisits      = 20000
	checkEvery     = 256
	noValue        = "-"
)

type direction int

const (
	asRequest direction = iota
	asResponse
)

type resolver struct {
	old    *openapi.Resolver
	new    *openapi.Resolver
	budget *budget
	equal  map[pair]bool
}

type pair struct {
	old uintptr
	new uintptr
}

type budget struct {
	ctx       context.Context
	visits    int
	steps     int
	exhausted bool
	cut       bool
	compared  map[compareKey]int
}

type compareKey struct {
	old uintptr
	new uintptr
	way direction
}

func newBudget(ctx context.Context) *budget {
	return &budget{ctx: ctx, compared: map[compareKey]int{}}
}

func (b *budget) spend() bool {
	if b.exhausted {
		return false
	}
	b.visits++
	if b.visits > maxVisits || b.visits%checkEvery == 0 && b.ctx.Err() != nil {
		b.exhausted = true
	}
	return !b.exhausted
}

func (b *budget) step() bool {
	b.steps++
	if b.steps%checkEvery == 0 && b.ctx.Err() != nil {
		b.exhausted = true
	}
	return !b.exhausted
}

func (b *budget) incomplete() bool {
	return b.exhausted || b.cut
}

func (b *budget) tooDeep(depth int) bool {
	if depth <= maxSchemaDepth {
		return false
	}
	b.cut = true
	return true
}

func (r resolver) firstVisit(oldSchema, newSchema any, way direction, depth int) bool {
	oldID := openapi.Identity(jsonvalue.AsMap(r.old.Resolve(oldSchema)))
	newID := openapi.Identity(jsonvalue.AsMap(r.new.Resolve(newSchema)))
	if oldID == 0 || newID == 0 {
		return true
	}
	key := compareKey{oldID, newID, way}
	if earlier, seen := r.budget.compared[key]; seen && earlier <= depth {
		return false
	}
	r.budget.compared[key] = depth
	return true
}

func textOf(value any) string {
	if value == nil {
		return ""
	}
	if text, isNumber := openapi.NumberText(value); isNumber {
		return text
	}
	return fmt.Sprint(value)
}

func (r resolver) same(oldValue, newValue any) bool {
	assumed := map[pair]bool{}
	if !r.sameValue(oldValue, newValue, assumed) {
		return false
	}
	for key := range assumed {
		r.equal[key] = true
	}
	return true
}

func (r resolver) sameValue(oldValue, newValue any, assumed map[pair]bool) bool {
	if first, isMap := oldValue.(map[string]any); isMap {
		oldValue = r.old.Resolve(first)
	}
	if second, isMap := newValue.(map[string]any); isMap {
		newValue = r.new.Resolve(second)
	}
	switch first := oldValue.(type) {
	case map[string]any:
		second, isMap := newValue.(map[string]any)
		return isMap && r.sameMap(first, second, assumed)
	case []any:
		second, isList := newValue.([]any)
		if !isList || len(first) != len(second) {
			return false
		}
		for index := range first {
			if !r.sameValue(first[index], second[index], assumed) {
				return false
			}
		}
		return true
	}
	return sameScalar(oldValue, newValue)
}

func (r resolver) sameMap(first, second map[string]any, assumed map[pair]bool) bool {
	key := pair{openapi.Identity(first), openapi.Identity(second)}
	if known, seen := r.equal[key]; seen {
		return known
	}
	if assumed[key] {
		return true
	}
	assumed[key] = true
	if len(first) != len(second) || !r.budget.step() {
		r.equal[key] = false
		return false
	}
	for name, value := range first {
		other, present := second[name]
		if !present || !r.sameValue(value, other, assumed) {
			r.equal[key] = false
			return false
		}
	}
	return true
}

func sameScalar(first, second any) bool {
	if left, isNumber := openapi.Number(first); isNumber {
		right, alsoNumber := openapi.Number(second)
		return alsoNumber && left.Cmp(right) == 0
	}
	return first == second
}

type schemaView struct {
	types      []string
	nullable   bool
	enum       []string
	hasEnum    bool
	properties map[string]any
	required   map[string]bool
	items      any
	numbers    map[string]any
	lower      *openapi.Bound
	upper      *openapi.Bound
	multiple   any
	unique     bool
	format     string
	pattern    string
	closed     bool
	extra      any
	groups     map[string][][]any
	merged     map[uintptr]bool
}

var (
	numericLimits = []string{"minLength", "maxLength", "minItems", "maxItems", "minProperties", "maxProperties"}
	lowerLimits   = map[string]bool{"minLength": true, "minItems": true, "minProperties": true}
	compositions  = []string{"oneOf", "anyOf"}
)

func (r resolver) view(side *openapi.Resolver, schema any, depth int) schemaView {
	view := schemaView{properties: map[string]any{}, required: map[string]bool{}, numbers: map[string]any{}, groups: map[string][][]any{}, merged: map[uintptr]bool{}}
	r.collect(side, schema, &view, depth)
	slices.Sort(view.types)
	return view
}

func (r resolver) collect(side *openapi.Resolver, schema any, view *schemaView, depth int) {
	object := jsonvalue.AsMap(side.Resolve(schema))
	if object == nil || view.merged[openapi.Identity(object)] {
		return
	}
	view.merged[openapi.Identity(object)] = true
	if r.budget.tooDeep(depth) || !r.budget.spend() {
		return
	}
	switch typed := object["type"].(type) {
	case string:
		view.types = appendOnce(view.types, typed)
	case []any:
		for _, item := range typed {
			if name := textOf(item); name == nullType {
				view.nullable = true
			} else {
				view.types = appendOnce(view.types, name)
			}
		}
	}
	if object["nullable"] == true {
		view.nullable = true
	}
	if values, ok := object["enum"].([]any); ok {
		view.hasEnum = true
		for _, value := range values {
			view.enum = appendOnce(view.enum, textOf(value))
		}
	}
	for name, property := range jsonvalue.AsMap(object["properties"]) {
		if _, seen := view.properties[name]; !seen {
			view.properties[name] = property
		}
	}
	for _, name := range jsonvalue.AsList(object["required"]) {
		view.required[textOf(name)] = true
	}
	if object["items"] != nil && view.items == nil {
		view.items = object["items"]
	}
	for _, limit := range numericLimits {
		if _, isNumber := openapi.Number(object[limit]); isNumber {
			view.numbers[limit] = object[limit]
		}
	}
	if bound, ok := openapi.LowerBound(object); ok && (view.lower == nil || bound.Tighter(*view.lower, true)) {
		view.lower = &bound
	}
	if bound, ok := openapi.UpperBound(object); ok && (view.upper == nil || bound.Tighter(*view.upper, false)) {
		view.upper = &bound
	}
	if step, isNumber := openapi.Number(object["multipleOf"]); isNumber && step.Sign() > 0 {
		view.multiple = object["multipleOf"]
	}
	if object["uniqueItems"] == true {
		view.unique = true
	}
	if format := textOf(object["format"]); format != "" {
		view.format = format
	}
	if pattern := textOf(object["pattern"]); pattern != "" {
		view.pattern = pattern
	}
	switch extra := object["additionalProperties"].(type) {
	case bool:
		view.closed = view.closed || !extra
	case map[string]any:
		if view.extra == nil {
			view.extra = extra
		}
	}
	for _, part := range jsonvalue.AsList(object["allOf"]) {
		r.collect(side, part, view, depth+1)
	}
	for _, keyword := range compositions {
		var options []any
		for _, part := range jsonvalue.AsList(object[keyword]) {
			if r.isNull(side, part) {
				view.nullable = true
			} else {
				options = append(options, part)
			}
		}
		if len(options) > 0 {
			view.groups[keyword] = append(view.groups[keyword], options)
		}
	}
	if len(view.types) == 0 && len(view.properties) > 0 {
		view.types = []string{"object"}
	}
}

const nullType = "null"

func (r resolver) isNull(side *openapi.Resolver, schema any) bool {
	object := jsonvalue.AsMap(side.Resolve(schema))
	switch typed := object["type"].(type) {
	case string:
		return typed == nullType
	case []any:
		return len(typed) == 1 && textOf(typed[0]) == nullType
	}
	return false
}

func appendOnce(items []string, item string) []string {
	if slices.Contains(items, item) {
		return items
	}
	return append(items, item)
}

type reporter func(severity Severity, where string, said locales.Message)

func (r resolver) schemas(oldSchema, newSchema any, way direction, where string, report reporter) {
	r.compareSchemas(oldSchema, newSchema, way, where, report, 0)
}

func (r resolver) compareSchemas(oldSchema, newSchema any, way direction, where string, report reporter, depth int) {
	if r.same(oldSchema, newSchema) || r.budget.blind(r.old.Resolve(oldSchema), r.new.Resolve(newSchema)) || r.budget.tooDeep(depth) || !r.budget.spend() || !r.firstVisit(oldSchema, newSchema, way, depth) {
		return
	}
	before := r.view(r.old, oldSchema, 0)
	after := r.view(r.new, newSchema, 0)
	r.align(&before, &after)
	r.compareTypes(before, after, way, where, report)
	r.compareEnums(before, after, way, where, report)
	r.compareLimits(before, after, way, where, report)
	r.compareFormat(before, after, way, where, report)
	if before.pattern != after.pattern && (before.pattern != "" || after.pattern != "") {
		report(Informational, where, locales.New(locales.LintDiffPatternChanged, nil))
	}
	r.compareCompositions(before, after, oldSchema, newSchema, way, where, report, depth)
	r.compareExtraProperties(before, after, way, where, report, depth)
	r.compareProperties(before, after, way, where, report, depth)
	if before.items != nil && after.items != nil {
		r.compareSchemas(before.items, after.items, way, where+"[]", report, depth+1)
	}
}

func (r resolver) align(before, after *schemaView) {
	for _, keyword := range compositions {
		oldCount, newCount := len(before.groups[keyword]), len(after.groups[keyword])
		if oldCount != newCount {
			r.absorbSingles(r.old, before, keyword, newCount)
			r.absorbSingles(r.new, after, keyword, oldCount)
		}
	}
	if len(before.types) == 0 && len(before.properties) > 0 {
		before.types = []string{"object"}
	}
	if len(after.types) == 0 && len(after.properties) > 0 {
		after.types = []string{"object"}
	}
	slices.Sort(before.types)
	slices.Sort(after.types)
}

func (r resolver) absorbSingles(side *openapi.Resolver, view *schemaView, keyword string, keep int) {
	var kept [][]any
	for index, group := range view.groups[keyword] {
		if index >= keep && len(group) == 1 {
			r.collect(side, group[0], view, 1)
		} else {
			kept = append(kept, group)
		}
	}
	view.groups[keyword] = kept
}

func tightness(way direction, tighter bool) Severity {
	if tighter == (way == asRequest) {
		return Breaking
	}
	return NonBreaking
}

func valueOrNone(value string) string {
	if value == "" {
		return noValue
	}
	return value
}

func (r resolver) compareFormat(before, after schemaView, way direction, where string, report reporter) {
	switch {
	case before.format == after.format:
		return
	case before.format == "" || after.format == "":
		report(tightness(way, before.format == ""), where, locales.New(locales.LintDiffFormatChanged, locales.Params{"old": valueOrNone(before.format), "new": valueOrNone(after.format)}))
	default:
		report(Breaking, where, locales.New(locales.LintDiffFormatChanged, locales.Params{"old": before.format, "new": after.format}))
	}
}

func (r resolver) compareTypes(before, after schemaView, way direction, where string, report reporter) {
	switch {
	case len(before.types) > 0 && len(after.types) > 0 && !slices.Equal(before.types, after.types):
		removed, added := difference(before.types, after.types), difference(after.types, before.types)
		widened := len(removed) == 0
		narrowed := len(added) == 0
		switch {
		case way == asRequest && widened:
			report(NonBreaking, where, locales.New(locales.LintDiffTypeWidened, locales.Params{"types": locales.Unit(after.types)}))
		case way == asResponse && narrowed:
			report(NonBreaking, where, locales.New(locales.LintDiffTypeNarrowed, locales.Params{"types": locales.Unit(after.types)}))
		default:
			report(Breaking, where, locales.New(locales.LintDiffTypeChanged, locales.Params{"old": locales.Unit(before.types), "new": locales.Unit(after.types)}))
		}
	case len(before.types) == 0 && len(after.types) > 0:
		report(tightness(way, true), where, locales.New(locales.LintDiffTypeChanged, locales.Params{"old": noValue, "new": locales.Unit(after.types)}))
	case len(before.types) > 0 && len(after.types) == 0:
		report(tightness(way, false), where, locales.New(locales.LintDiffTypeChanged, locales.Params{"old": locales.Unit(before.types), "new": noValue}))
	}
	switch {
	case before.nullable && !after.nullable && way == asRequest:
		report(Breaking, where, locales.New(locales.LintDiffNullRejected, nil))
	case !before.nullable && after.nullable && way == asResponse:
		report(Breaking, where, locales.New(locales.LintDiffNullReturned, nil))
	case before.nullable != after.nullable:
		report(NonBreaking, where, locales.New(locales.LintDiffNullabilityChanged, nil))
	}
}

func difference(first, second []string) []string {
	var only []string
	for _, item := range first {
		if !slices.Contains(second, item) {
			only = append(only, item)
		}
	}
	return only
}

func (r resolver) compareEnums(before, after schemaView, way direction, where string, report reporter) {
	switch {
	case !before.hasEnum && after.hasEnum:
		severity := Breaking
		if way == asResponse {
			severity = NonBreaking
		}
		report(severity, where, locales.New(locales.LintDiffEnumLimited, nil))
		return
	case before.hasEnum && !after.hasEnum:
		severity := NonBreaking
		if way == asResponse {
			severity = Breaking
		}
		report(severity, where, locales.New(locales.LintDiffEnumLimitRemoved, nil))
		return
	}
	removed, added := difference(before.enum, after.enum), difference(after.enum, before.enum)
	if len(removed) > 0 {
		severity := Breaking
		if way == asResponse {
			severity = NonBreaking
		}
		report(severity, where, locales.New(locales.LintDiffEnumRemoved, locales.Params{"values": locales.Unit(removed)}))
	}
	if len(added) > 0 {
		severity := NonBreaking
		if way == asResponse {
			severity = Informational
		}
		report(severity, where, locales.New(locales.LintDiffEnumAdded, locales.Params{"values": locales.Unit(added)}))
	}
}

type limitChange struct {
	name    string
	oldText string
	newText string
	tighter bool
	looser  bool
}

func (r resolver) compareLimits(before, after schemaView, way direction, where string, report reporter) {
	var changes []limitChange
	for _, limit := range numericLimits {
		oldValue, hadOld := before.numbers[limit]
		newValue, hasNew := after.numbers[limit]
		change := limitChange{name: limit, oldText: noValue, newText: noValue}
		if hadOld {
			change.oldText = textOf(oldValue)
		}
		if hasNew {
			change.newText = textOf(newValue)
		}
		switch {
		case hadOld && hasNew:
			order := compareNumbers(newValue, oldValue)
			if !lowerLimits[limit] {
				order = -order
			}
			change.tighter, change.looser = order > 0, order < 0
		default:
			change.tighter, change.looser = hasNew && !hadOld, hadOld && !hasNew
		}
		changes = append(changes, change)
	}
	changes = append(changes, boundChange("minimum", before.lower, after.lower, true), boundChange("maximum", before.upper, after.upper, false))
	changes = append(changes, multipleChange(before.multiple, after.multiple), uniqueChange(before.unique, after.unique))
	for _, change := range changes {
		if !change.tighter && !change.looser {
			continue
		}
		message := locales.New(locales.LintDiffLimitChanged, locales.Params{"limit": change.name, "old": change.oldText, "new": change.newText})
		if change.tighter && change.looser {
			report(Breaking, where, message)
		} else {
			report(tightness(way, change.tighter), where, message)
		}
	}
}

func compareNumbers(first, second any) int {
	left, _ := openapi.Number(first)
	right, _ := openapi.Number(second)
	return left.Cmp(right)
}

func boundText(bound *openapi.Bound) string {
	if bound == nil {
		return noValue
	}
	if bound.Exclusive {
		return textOf(bound.Value) + " (exclusive)"
	}
	return textOf(bound.Value)
}

func boundChange(name string, before, after *openapi.Bound, lower bool) limitChange {
	change := limitChange{name: name, oldText: boundText(before), newText: boundText(after)}
	switch {
	case before == nil && after != nil:
		change.tighter = true
	case before != nil && after == nil:
		change.looser = true
	case before != nil && after != nil:
		change.tighter, change.looser = after.Tighter(*before, lower), before.Tighter(*after, lower)
	}
	return change
}

func multipleChange(before, after any) limitChange {
	change := limitChange{name: "multipleOf", oldText: noValue, newText: noValue}
	switch {
	case before == nil && after != nil:
		change.newText, change.tighter = textOf(after), true
	case before != nil && after == nil:
		change.oldText, change.looser = textOf(before), true
	case before != nil && after != nil && compareNumbers(before, after) != 0:
		change.oldText, change.newText = textOf(before), textOf(after)
		oldNumber, _ := openapi.Number(before)
		newNumber, _ := openapi.Number(after)
		change.tighter = new(big.Rat).Quo(newNumber, oldNumber).IsInt()
		change.looser = new(big.Rat).Quo(oldNumber, newNumber).IsInt()
		if !change.tighter && !change.looser {
			change.tighter, change.looser = true, true
		}
	}
	return change
}

func uniqueChange(before, after bool) limitChange {
	return limitChange{name: "uniqueItems", oldText: fmt.Sprint(before), newText: fmt.Sprint(after), tighter: after && !before, looser: before && !after}
}

func (r resolver) compareExtraProperties(before, after schemaView, way direction, where string, report reporter, depth int) {
	oldLevel, newLevel := before.extraLevel(), after.extraLevel()
	switch {
	case newLevel > oldLevel:
		report(tightness(way, true), where, locales.New(locales.LintDiffExtraPropertiesRestricted, nil))
	case newLevel < oldLevel:
		report(tightness(way, false), where, locales.New(locales.LintDiffExtraPropertiesAllowed, nil))
	case newLevel == extraSchema:
		r.compareSchemas(before.extra, after.extra, way, where+".*", report, depth+1)
	}
}

const (
	extraOpen = iota
	extraSchema
	extraClosed
)

func (v schemaView) extraLevel() int {
	switch {
	case v.closed:
		return extraClosed
	case v.extra != nil:
		return extraSchema
	}
	return extraOpen
}

func (r resolver) compareCompositions(before, after schemaView, oldSchema, newSchema any, way direction, where string, report reporter, depth int) {
	for _, keyword := range compositions {
		oldGroups, newGroups := before.groups[keyword], after.groups[keyword]
		for index := range min(len(oldGroups), len(newGroups)) {
			r.compareOptions(keyword, oldGroups[index], newGroups[index], way, where+"."+keyword, report, depth)
		}
		for _, group := range oldGroups[min(len(oldGroups), len(newGroups)):] {
			r.compareLoneGroup(keyword, group, newSchema, true, way, where, report, depth)
		}
		for _, group := range newGroups[min(len(oldGroups), len(newGroups)):] {
			r.compareLoneGroup(keyword, group, oldSchema, false, way, where, report, depth)
		}
	}
}

func (r resolver) compareLoneGroup(keyword string, group []any, other any, removed bool, way direction, where string, report reporter, depth int) {
	for _, option := range group {
		if (removed && r.same(option, other)) || (!removed && r.same(other, option)) {
			if removed {
				r.compareOptions(keyword, group, []any{other}, way, where+"."+keyword, report, depth)
			} else {
				r.compareOptions(keyword, []any{other}, group, way, where+"."+keyword, report, depth)
			}
			return
		}
	}
	code := locales.LintDiffCompositionAdded
	if removed {
		code = locales.LintDiffCompositionRemoved
	}
	report(tightness(way, !removed), where, locales.New(code, locales.Params{"keyword": keyword}))
}

func (r resolver) compareOptions(keyword string, oldOptions, newOptions []any, way direction, where string, report reporter, depth int) {
	oldLeft, newLeft := make([]bool, len(oldOptions)), make([]bool, len(newOptions))
	for index, option := range oldOptions {
		for other, candidate := range newOptions {
			if !newLeft[other] && r.same(option, candidate) {
				oldLeft[index], newLeft[other] = true, true
				break
			}
		}
	}
	var inlineOld, inlineNew []int
	for index, option := range oldOptions {
		if oldLeft[index] {
			continue
		}
		name := optionName(option)
		matched := false
		for other, candidate := range newOptions {
			if !newLeft[other] && name != "" && name == optionName(candidate) {
				r.compareSchemas(option, candidate, way, where+"."+name, report, depth+1)
				oldLeft[index], newLeft[other], matched = true, true, true
				break
			}
		}
		if !matched && name == "" {
			inlineOld = append(inlineOld, index)
		}
	}
	for other, candidate := range newOptions {
		if !newLeft[other] && optionName(candidate) == "" {
			inlineNew = append(inlineNew, other)
		}
	}
	for position := range min(len(inlineOld), len(inlineNew)) {
		first, second := inlineOld[position], inlineNew[position]
		r.compareSchemas(oldOptions[first], newOptions[second], way, fmt.Sprintf("%s[%d]", where, second), report, depth+1)
		oldLeft[first], newLeft[second] = true, true
	}
	for index := range oldOptions {
		if !oldLeft[index] {
			severity := Breaking
			if way == asResponse {
				severity = NonBreaking
			}
			report(severity, where, locales.New(locales.LintDiffCompositionOptionRemoved, locales.Params{"keyword": keyword}))
		}
	}
	for other := range newOptions {
		if !newLeft[other] {
			severity := NonBreaking
			if way == asResponse {
				severity = Informational
			}
			report(severity, where, locales.New(locales.LintDiffCompositionOptionAdded, locales.Params{"keyword": keyword}))
		}
	}
}

func optionName(option any) string {
	reference := textOf(jsonvalue.AsMap(option)["$ref"])
	if reference == "" {
		return ""
	}
	return reference[strings.LastIndexAny(reference, "/#")+1:]
}

func (r resolver) compareProperties(before, after schemaView, way direction, where string, report reporter, depth int) {
	names := make([]string, 0, len(before.properties))
	for name := range before.properties {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		place := where + "." + name
		next, kept := after.properties[name]
		switch {
		case !kept && way == asResponse:
			report(Breaking, place, locales.New(locales.LintDiffPropertyRemoved, nil))
		case !kept:
			report(NonBreaking, place, locales.New(locales.LintDiffPropertyRemoved, nil))
		default:
			r.compareSchemas(before.properties[name], next, way, place, report, depth+1)
		}
		wasRequired, isRequired := before.required[name], after.required[name]
		switch {
		case kept && !wasRequired && isRequired && way == asRequest:
			report(Breaking, place, locales.New(locales.LintDiffPropertyNowRequired, nil))
		case kept && wasRequired && !isRequired && way == asResponse:
			report(Breaking, place, locales.New(locales.LintDiffPropertyNotAlwaysPresent, nil))
		case kept && wasRequired != isRequired:
			report(NonBreaking, place, locales.New(locales.LintDiffRequiredChanged, nil))
		}
	}
	added := make([]string, 0)
	for name := range after.properties {
		if _, existed := before.properties[name]; !existed {
			added = append(added, name)
		}
	}
	sort.Strings(added)
	for _, name := range added {
		place := where + "." + name
		switch {
		case way == asRequest && after.required[name]:
			report(Breaking, place, locales.New(locales.LintDiffRequiredPropertyAdded, nil))
		default:
			report(NonBreaking, place, locales.New(locales.LintDiffPropertyAdded, nil))
		}
	}
}
