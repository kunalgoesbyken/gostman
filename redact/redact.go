package redact

import (
	"bytes"
	"encoding/json"
	"reflect"
	"slices"
	"sort"
	"strings"
	"sync"
	"unicode"
	"unicode/utf8"
)

const (
	markerOpen  = "{{"
	markerClose = "}}"
	growth      = 2
	mostLearned = 2048
	hardLearned = 4 * mostLearned
	Withheld    = "redacted:withheld"
)

type form struct {
	text    string
	label   string
	whole   bool
	wrapped bool
}

type learned struct {
	value  string
	forms  []form
	used   uint64
	round  uint64
	pinned bool
}

type span struct {
	start int
	end   int
	width int
	label string
}

type Scope int

const (
	AllValues Scope = iota
	SecretValues
	NoValues
)

type Redactor struct {
	mu         sync.RWMutex
	scope      Scope
	known      map[string]*learned
	entries    []*learned
	clock      uint64
	generation uint64
	margin     int
	round      uint64
	pinning    int
	pinned     int
	refused    map[string]pending
	lost       bool
}

type pending struct {
	label    string
	shortest int
}

func New() *Redactor {
	return NewScoped(AllValues)
}

func NewScoped(scope Scope) *Redactor {
	return &Redactor{scope: scope, known: map[string]*learned{}, refused: map[string]pending{}}
}

func (r *Redactor) keeps(label string) bool {
	return r.scope == AllValues || (r.scope == SecretValues && IsSensitiveName(label))
}

func Marker(label string) string {
	return markerOpen + label + markerClose
}

func (r *Redactor) Learn(label, value string) {
	if r.keeps(label) && isMeaningful(value) {
		r.remember(label, strings.TrimSpace(value), minimumLength, false)
	}
}

func (r *Redactor) LearnSecret(label, value string) {
	if r.scope != NoValues && isSecret(value) {
		r.remember(label, strings.TrimSpace(value), secretLength, true)
	}
}

func (r *Redactor) remember(label, value string, shortest int, secret bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.store(label, value, shortest, secret)
}

func (r *Redactor) store(label, value string, shortest int, secret bool) {
	r.clock++
	if known, found := r.known[value]; found {
		known.used, known.round = r.clock, r.round
		r.pin(known)
		return
	}
	if !secret && r.pinning == 0 && r.loose() >= hardLearned && !r.forget() {
		r.refuse(label, value, shortest)
		return
	}
	delete(r.refused, value)
	added := &learned{value: value, used: r.clock, round: r.round}
	r.pin(added)
	for _, variant := range variants(value, shortest) {
		reach := len(variant.text)
		if variant.wrapped {
			reach *= wrapMargin
		}
		added.forms = append(added.forms, form{text: variant.text, label: label, whole: len(variant.text) < wholeTokenBelow, wrapped: variant.wrapped})
		r.margin = max(r.margin, reach)
	}
	r.known[value] = added
	r.entries = append(r.entries, added)
	r.generation++
	for r.loose() > mostLearned && r.forget() {
	}
}

func (r *Redactor) refuse(label, value string, shortest int) {
	if _, found := r.refused[value]; !found && len(r.refused) >= hardLearned {
		r.lost = true
	} else {
		r.refused[value] = pending{label: label, shortest: shortest}
	}
	r.generation++
}

func (r *Redactor) overflowed() bool {
	return r.lost || len(r.refused) > 0
}

func (r *Redactor) loose() int {
	return len(r.entries) - r.pinned
}

func (r *Redactor) pin(entry *learned) {
	if r.pinning > 0 && !entry.pinned {
		entry.pinned = true
		r.pinned++
	}
}

func (r *Redactor) forget() bool {
	oldest := -1
	for index, entry := range r.entries {
		if entry.pinned || entry.round == r.round {
			continue
		}
		if oldest < 0 || entry.used < r.entries[oldest].used {
			oldest = index
		}
	}
	if oldest < 0 {
		return false
	}
	delete(r.known, r.entries[oldest].value)
	r.entries = slices.Delete(r.entries, oldest, oldest+1)
	return true
}

func (r *Redactor) Keep(learn func()) {
	r.mu.Lock()
	r.pinning++
	r.mu.Unlock()
	defer func() {
		r.mu.Lock()
		r.pinning--
		r.mu.Unlock()
	}()
	learn()
}

func (r *Redactor) NextRound() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.round++
	for value, waiting := range r.refused {
		r.store(waiting.label, value, waiting.shortest, false)
	}
}

func (r *Redactor) Generation() uint64 {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.generation
}

func (r *Redactor) longest() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.margin
}

func isWordRune(symbol rune) bool {
	return unicode.IsLetter(symbol) || unicode.IsDigit(symbol)
}

func (f form) standsAlone(text string, start, end int) bool {
	if !f.whole {
		return true
	}
	first, _ := utf8.DecodeRuneInString(f.text)
	last, _ := utf8.DecodeLastRuneInString(f.text)
	before, _ := utf8.DecodeLastRuneInString(text[:start])
	after, _ := utf8.DecodeRuneInString(text[end:])
	return !(isWordRune(first) && isWordRune(before)) && !(isWordRune(last) && isWordRune(after))
}

func occurrences(text string, wanted form) []span {
	var found []span
	for offset := 0; ; {
		index := strings.Index(text[offset:], wanted.text)
		if index < 0 {
			return found
		}
		start := offset + index
		end := start + len(wanted.text)
		if wanted.standsAlone(text, start, end) {
			found = append(found, span{start: start, end: end, width: len(wanted.text), label: wanted.label})
		}
		offset = start + 1
	}
}

func merge(found []span) []span {
	sort.SliceStable(found, func(i, j int) bool { return found[i].start < found[j].start })
	var merged []span
	for _, next := range found {
		if len(merged) == 0 || next.start >= merged[len(merged)-1].end {
			merged = append(merged, next)
			continue
		}
		last := &merged[len(merged)-1]
		last.end = max(last.end, next.end)
		if next.width > last.width {
			last.width, last.label = next.width, next.label
		}
	}
	return merged
}

func (r *Redactor) spans(text string, longOnly bool) []span {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.overflowed() && text != "" {
		return []span{{start: 0, end: len(text), width: len(text), label: Withheld}}
	}
	var found []span
	unbroken, hasBreaks := unwrap(text)
	for _, entry := range r.entries {
		for _, wanted := range entry.forms {
			switch {
			case longOnly && wanted.whole:
			case wanted.wrapped && hasBreaks:
				found = append(found, unbroken.occurrences(wanted)...)
				found = append(found, occurrences(text, wanted)...)
			default:
				found = append(found, occurrences(text, wanted)...)
			}
		}
	}
	return merge(found)
}

func (r *Redactor) Text(text string) string {
	return r.render(text, false)
}

func (r *Redactor) LongText(text string) string {
	return r.render(text, true)
}

func (r *Redactor) render(text string, longOnly bool) string {
	found := r.spans(text, longOnly)
	if len(found) == 0 {
		return text
	}
	var cleaned strings.Builder
	position := 0
	for _, hit := range found {
		cleaned.WriteString(text[position:hit.start])
		cleaned.WriteString(Marker(hit.label))
		position = hit.end
	}
	cleaned.WriteString(text[position:])
	return cleaned.String()
}

func cutAtRune(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	limit = max(limit, 0)
	for limit > 0 && !utf8.RuneStart(text[limit]) {
		limit--
	}
	return text[:limit]
}

func (r *Redactor) Excerpt(text string, limit int) (string, bool) {
	margin := r.longest()
	for size := max(limit+margin, 1); ; size *= growth {
		window := cutAtRune(text, size)
		cleaned := r.Text(window)
		if len(window) == len(text) {
			return cutAtRune(cleaned, limit), len(cleaned) > limit
		}
		if settled := cutAtRune(cleaned, len(cleaned)-margin); len(settled) >= limit {
			return cutAtRune(settled, limit), true
		}
	}
}

func (r *Redactor) Find(text string) (string, bool) {
	return first(r.Labels(text))
}

func (r *Redactor) FindLong(text string) (string, bool) {
	return first(r.labels(text, true))
}

func first(labels []string) (string, bool) {
	if len(labels) == 0 {
		return "", false
	}
	return labels[0], true
}

func (r *Redactor) Labels(text string) []string {
	return r.labels(text, false)
}

func (r *Redactor) labels(text string, longOnly bool) []string {
	found := r.spans(text, longOnly)
	labels := make([]string, 0, len(found))
	for _, hit := range found {
		labels = append(labels, hit.label)
	}
	return labels
}

func (r *Redactor) tree(node any) any {
	switch value := node.(type) {
	case string:
		return r.Text(value)
	case json.Number:
		return r.number(value)
	case []any:
		for index, item := range value {
			value[index] = r.tree(item)
		}
		return value
	case map[string]any:
		cleaned := make(map[string]any, len(value))
		for key, item := range value {
			cleaned[r.Text(key)] = r.tree(item)
		}
		return cleaned
	default:
		return node
	}
}

func (r *Redactor) number(value json.Number) any {
	text := value.String()
	if len(r.spans(text, true)) > 0 {
		return r.LongText(text)
	}
	return value
}

func Clean[T any](r *Redactor, value T) (T, error) {
	var cleaned T
	encoded, err := json.Marshal(value)
	if err != nil {
		return cleaned, err
	}
	decoder := json.NewDecoder(bytes.NewReader(encoded))
	decoder.UseNumber()
	var parsed any
	if err := decoder.Decode(&parsed); err != nil {
		return cleaned, err
	}
	rewritten, err := json.Marshal(r.tree(parsed))
	if err != nil {
		return cleaned, err
	}
	if err := json.Unmarshal(rewritten, &cleaned); err != nil {
		return cleaned, err
	}
	original, target := reflect.ValueOf(value), reflect.ValueOf(&cleaned).Elem()
	if original.IsValid() && original.Type() == target.Type() {
		r.restorePlain(original, target)
	}
	return cleaned, nil
}
