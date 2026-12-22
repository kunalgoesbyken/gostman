package workspace

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

const (
	FlowsDirectory   = "flows"
	flowFallbackStem = "flow"
	flowIdPrefix     = "flow-"
)

type FlowCheck struct {
	Expression string      `json:"expression,omitempty" yaml:"expression,omitempty"`
	Operator   string      `json:"operator,omitempty" yaml:"operator,omitempty"`
	Value      string      `json:"value,omitempty" yaml:"value,omitempty"`
	Enabled    *bool       `json:"enabled,omitempty" yaml:"enabled,omitempty"`
	Match      string      `json:"match,omitempty" yaml:"match,omitempty"`
	Conditions []FlowCheck `json:"conditions,omitempty" yaml:"conditions,omitempty"`
}

type flowLeaf struct {
	Expression string `json:"expression" yaml:"expression"`
	Operator   string `json:"operator,omitempty" yaml:"operator,omitempty"`
	Value      string `json:"value,omitempty" yaml:"value,omitempty"`
	Enabled    *bool  `json:"enabled,omitempty" yaml:"enabled,omitempty"`
}

type flowGroup struct {
	Match      string      `json:"match,omitempty" yaml:"match,omitempty"`
	Conditions []FlowCheck `json:"conditions" yaml:"conditions"`
}

func (c FlowCheck) written() any {
	if len(c.Conditions) > 0 {
		return flowGroup{Match: c.Match, Conditions: c.Conditions}
	}
	return flowLeaf{Expression: c.Expression, Operator: c.Operator, Value: c.Value, Enabled: c.Enabled}
}

func (c FlowCheck) MarshalYAML() (any, error) {
	return c.written(), nil
}

func (c FlowCheck) MarshalJSON() ([]byte, error) {
	return json.Marshal(c.written())
}

type FlowVariable struct {
	Name     string `json:"name" yaml:"name"`
	Type     string `json:"type,omitempty" yaml:"type,omitempty"`
	Value    string `json:"value,omitempty" yaml:"value,omitempty"`
	Input    bool   `json:"input,omitempty" yaml:"input,omitempty"`
	Required bool   `json:"required,omitempty" yaml:"required,omitempty"`
}

type FlowRetry struct {
	Times   int         `json:"times,omitempty" yaml:"times,omitempty"`
	DelayMs int64       `json:"delayMs,omitempty" yaml:"delayMs,omitempty"`
	Until   []FlowCheck `json:"until,omitempty" yaml:"until,omitempty"`
}

type FlowValue struct {
	Name   string `json:"name" yaml:"name"`
	Value  string `json:"value,omitempty" yaml:"value,omitempty"`
	Step   string `json:"step,omitempty" yaml:"step,omitempty"`
	Source string `json:"source,omitempty" yaml:"source,omitempty"`
	Path   string `json:"path,omitempty" yaml:"path,omitempty"`
}

type FlowCase struct {
	Label      string      `json:"label,omitempty" yaml:"label,omitempty"`
	Match      string      `json:"match,omitempty" yaml:"match,omitempty"`
	Conditions []FlowCheck `json:"conditions,omitempty" yaml:"conditions,omitempty"`
	Target     string      `json:"target,omitempty" yaml:"target,omitempty"`
}

type FlowInput struct {
	Target string `json:"target" yaml:"target"`
	Name   string `json:"name" yaml:"name"`
	Value  string `json:"value,omitempty" yaml:"value,omitempty"`
	Step   string `json:"step,omitempty" yaml:"step,omitempty"`
	Source string `json:"source,omitempty" yaml:"source,omitempty"`
	Path   string `json:"path,omitempty" yaml:"path,omitempty"`
}

type FlowStep struct {
	Id         string            `json:"id" yaml:"id"`
	Kind       string            `json:"kind" yaml:"kind"`
	Label      string            `json:"label,omitempty" yaml:"label,omitempty"`
	Note       string            `json:"note,omitempty" yaml:"note,omitempty"`
	Request    string            `json:"request,omitempty" yaml:"request,omitempty"`
	RequestId  string            `json:"requestId,omitempty" yaml:"requestId,omitempty"`
	Flow       string            `json:"flow,omitempty" yaml:"flow,omitempty"`
	FlowId     string            `json:"flowId,omitempty" yaml:"flowId,omitempty"`
	Times      int               `json:"times,omitempty" yaml:"times,omitempty"`
	DelayMs    int64             `json:"delayMs,omitempty" yaml:"delayMs,omitempty"`
	Variables  map[string]string `json:"variables,omitempty" yaml:"variables,omitempty"`
	Inputs     []FlowInput       `json:"inputs,omitempty" yaml:"inputs,omitempty"`
	Retry      *FlowRetry        `json:"retry,omitempty" yaml:"retry,omitempty"`
	OnFailure  string            `json:"onFailure,omitempty" yaml:"onFailure,omitempty"`
	Values     []FlowValue       `json:"values,omitempty" yaml:"values,omitempty"`
	Source     string            `json:"source,omitempty" yaml:"source,omitempty"`
	Step       string            `json:"step,omitempty" yaml:"step,omitempty"`
	Path       string            `json:"path,omitempty" yaml:"path,omitempty"`
	As         string            `json:"as,omitempty" yaml:"as,omitempty"`
	IndexAs    string            `json:"indexAs,omitempty" yaml:"indexAs,omitempty"`
	Match      string            `json:"match,omitempty" yaml:"match,omitempty"`
	Conditions []FlowCheck       `json:"conditions,omitempty" yaml:"conditions,omitempty"`
	Until      []FlowCheck       `json:"until,omitempty" yaml:"until,omitempty"`
	Cases      []FlowCase        `json:"cases,omitempty" yaml:"cases,omitempty"`
	TimeoutMs  int64             `json:"timeoutMs,omitempty" yaml:"timeoutMs,omitempty"`
	Then       string            `json:"then,omitempty" yaml:"then,omitempty"`
	Else       string            `json:"else,omitempty" yaml:"else,omitempty"`
	Steps      []FlowStep        `json:"steps,omitempty" yaml:"steps,omitempty"`
	Ms         *int64            `json:"ms,omitempty" yaml:"ms,omitempty"`
	Outcome    string            `json:"outcome,omitempty" yaml:"outcome,omitempty"`
	Message    string            `json:"message,omitempty" yaml:"message,omitempty"`
	Next       string            `json:"next,omitempty" yaml:"next,omitempty"`
}

type Flow struct {
	Id          string         `json:"id" yaml:"id"`
	Name        string         `json:"name" yaml:"name"`
	Description string         `json:"description,omitempty" yaml:"description,omitempty"`
	MaxSends    int            `json:"maxSends,omitempty" yaml:"maxSends,omitempty"`
	Variables   []FlowVariable `json:"variables,omitempty" yaml:"variables,omitempty"`
	Outputs     []FlowValue    `json:"outputs,omitempty" yaml:"outputs,omitempty"`
	Steps       []FlowStep     `json:"steps" yaml:"steps"`
}

func countSteps(steps []FlowStep) int {
	total := len(steps)
	for _, step := range steps {
		total += countSteps(step.Steps)
	}
	return total
}

func (f Flow) StepCount() int {
	return countSteps(f.Steps)
}

type flowEntry struct {
	flow Flow
	path string
}

func IsFlowFile(relative string) bool {
	return strings.HasPrefix(strings.ToLower(relative), FlowsDirectory+"/")
}

func directoryHoldsRequests(storage disk, directory string) bool {
	entries, err := storage.list(directory)
	if err != nil {
		return false
	}
	for _, entry := range entries {
		if holdsRequests(storage, directory, entry) {
			return true
		}
	}
	return false
}

func holdsRequests(storage disk, directory string, entry fs.DirEntry) bool {
	name := entry.Name()
	switch {
	case isHidden(name):
		return false
	case entry.IsDir() || strings.EqualFold(name, FolderFileName):
		return true
	case !entry.Type().IsRegular() || !isYAMLFile(name):
		return false
	}
	content, err := storage.read(joinPath(directory, name))
	if err != nil {
		return false
	}
	root, err := parseDocument(content)
	return err == nil && isRequestDocument(root) && !hasStepsKey(root)
}

func hasStepsKey(root *yaml.Node) bool {
	for index := 0; index+1 < len(root.Content); index += 2 {
		if root.Content[index].Value == "steps" {
			return true
		}
	}
	return false
}

func readFlow(root *yaml.Node) (flowEntry, error) {
	var entry flowEntry
	if err := root.Decode(&entry.flow); err != nil {
		return entry, &fileError{line: root.Line, message: strings.TrimPrefix(err.Error(), "yaml: ")}
	}
	if entry.flow.Steps == nil {
		entry.flow.Steps = []FlowStep{}
	}
	return entry, nil
}

func readFlowContent(root *yaml.Node) (Flow, error) {
	entry, err := readFlow(root)
	return entry.flow, err
}

func encodeFlow(flow Flow, previous []byte) ([]byte, error) {
	before, _ := parseDocument(previous)
	build := func(builder nodeBuilder) *yaml.Node {
		root := &yaml.Node{}
		if err := root.Encode(flow); err != nil {
			return mappingNode()
		}
		graftUnknownKeys(before, root, reflect.TypeOf(flow))
		if builder.quoteEverything {
			quoteStrings(root)
		}
		return root
	}
	return encodeVerified(build, readFlowContent)
}

func (s *scanner) flowFiles() {
	if !s.ahead.reserved[FlowsDirectory] {
		return
	}
	entries, err := s.disk.list(FlowsDirectory)
	if errors.Is(err, fs.ErrNotExist) {
		return
	}
	if err != nil {
		s.report(FlowsDirectory, err)
		return
	}
	for _, listed := range entries {
		name := listed.Name()
		if isHidden(name) || !listed.Type().IsRegular() || !isYAMLFile(name) {
			continue
		}
		s.addFlow(joinPath(FlowsDirectory, name))
	}
}

func (s *scanner) addFlow(relative string) {
	content, err := s.disk.read(relative)
	entry, err := decodeFile(content, err, readFlow)
	if err != nil {
		s.report(relative, err)
		return
	}
	entry.path = relative
	if strings.TrimSpace(entry.flow.Name) == "" {
		entry.flow.Name = stemOf(relative)
	}
	entry.flow.Id = uniqueId(entry.flow.Id, flowIdPrefix, relative, func(id string) bool { return s.flows[id] != nil })
	s.flows[entry.flow.Id] = &entry
}

func (w *Workspace) orderedFlows() []Flow {
	entries := make([]*flowEntry, 0, len(w.flows))
	for _, entry := range w.flows {
		entries = append(entries, entry)
	}
	sort.Slice(entries, func(first, second int) bool {
		firstName, secondName := strings.ToLower(entries[first].flow.Name), strings.ToLower(entries[second].flow.Name)
		if firstName != secondName {
			return firstName < secondName
		}
		return entries[first].path < entries[second].path
	})
	flows := make([]Flow, len(entries))
	for index, entry := range entries {
		flows[index] = entry.flow
	}
	return flows
}

func (w *Workspace) flowPath(entry *flowEntry, flow Flow) (string, error) {
	if entry.path != "" && sameStem(entry.flow.Name, flow.Name, flowFallbackStem) {
		return entry.path, nil
	}
	return w.freePath(FlowsDirectory, fileStem(flow.Name, flowFallbackStem), fileExtension, entry.path)
}

func (w *Workspace) storeFlow(flow Flow) error {
	if flow.Id == "" {
		return errMissingId
	}
	entry := w.flows[flow.Id]
	if entry == nil {
		entry = &flowEntry{}
	}
	target, err := w.flowPath(entry, flow)
	if err != nil {
		return err
	}
	isStored := entry.path == target && reflect.DeepEqual(entry.flow, flow)
	if entry.path != "" {
		if err := w.relocate(entry.path, target); err != nil {
			return err
		}
		entry.path = target
	}
	if isStored {
		return nil
	}
	var previous []byte
	if entry.path != "" {
		previous, _ = w.disk.read(target)
	}
	content, err := encodeFlow(flow, previous)
	if err != nil {
		return fmt.Errorf("%s: %w", flow.Name, err)
	}
	if err := w.disk.write(target, content); err != nil {
		return err
	}
	entry.flow, entry.path = flow, target
	w.flows[flow.Id] = entry
	return nil
}

func (w *Workspace) dropFlows(kept map[string]bool) error {
	for id, entry := range w.flows {
		if kept[id] {
			continue
		}
		if err := w.disk.remove(entry.path); err != nil {
			return err
		}
		delete(w.flows, id)
		w.forgetShown(shownFlow, id)
	}
	return nil
}

func (w *Workspace) SaveFlows(flows []Flow) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	defer w.beginListing()()
	if directoryHoldsRequests(w.disk, FlowsDirectory) {
		return errors.New("the flows folder of this workspace holds requests, so flows cannot be saved there; rename that folder first")
	}
	if len(flows) > 0 {
		if err := w.disk.makeDirectory(FlowsDirectory); err != nil {
			return err
		}
	}
	kept := map[string]bool{}
	for _, flow := range flows {
		kept[flow.Id] = true
		if err := w.storeFlow(flow); err != nil {
			return err
		}
		w.markShown(shownFlow, flow.Id)
	}
	keepUnseen(w, shownFlow, w.flows, kept)
	return w.dropFlows(kept)
}

func ReadFlowFile(path string) (Flow, error) {
	content, err := os.ReadFile(path)
	entry, err := decodeFile(content, err, readFlow)
	if err != nil {
		return Flow{}, fmt.Errorf("%s: %w", path, err)
	}
	if strings.TrimSpace(entry.flow.Name) == "" {
		entry.flow.Name = stemOf(filepath.ToSlash(path))
	}
	if entry.flow.Id == "" {
		entry.flow.Id = derivedId(flowIdPrefix, filepath.ToSlash(path), 0)
	}
	return entry.flow, nil
}
