package agent

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/mcpclient"
	"github.com/kunalgoesbyken/gostman/scan"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	folderDivider = "/"
	fileDivider   = `\`
)

var extractorSources = []string{"body", "header", "cookie", "status"}

var assertionOperators = []string{
	"eq", "neq", "gt", "gte", "lt", "lte", "contains", "notContains", "startsWith", "endsWith", "matches", "in", "length", "schema",
	"isDefined", "isUndefined", "isNull", "isEmpty", "isNotEmpty", "isTrue", "isFalse",
	"isNumber", "isString", "isBoolean", "isArray", "isObject",
}

type assertion struct {
	Expression string `json:"expression"`
	Operator   string `json:"operator"`
	Value      string `json:"value"`
	Enabled    bool   `json:"enabled"`
}

type extractor struct {
	Name       string `json:"name"`
	Source     string `json:"source"`
	Expression string `json:"expression"`
	Enabled    bool   `json:"enabled"`
}

type saveArguments struct {
	ID          string             `json:"id"`
	Name        *string            `json:"name"`
	Description *string            `json:"description"`
	Folder      *string            `json:"folder"`
	Method      *string            `json:"method"`
	URL         *string            `json:"url"`
	Headers     *map[string]string `json:"headers"`
	Body        *string            `json:"body"`
	BodyType    *string            `json:"body_type"`
	Tags        *[]string          `json:"tags"`
	Assertions  *[]assertion       `json:"assertions"`
	Extractors  *[]extractor       `json:"extractors"`
	Revision    string             `json:"revision"`
}

type saved struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Folder   string `json:"folder"`
	Created  bool   `json:"created"`
	Revision string `json:"revision"`
	Note     string `json:"note,omitempty"`
}

type revision struct {
	original workspace.Request
	request  workspace.Request
	supplied []string
	created  bool
}

func (r *revision) text(target *string, value *string) {
	if value == nil {
		return
	}
	*target = *value
	r.supplied = append(r.supplied, *value)
}

func (d *Desk) blankRequest() (workspace.Request, error) {
	defaults, err := d.client.catalog.Normalize(struct{}{})
	defaults.Auth.Type = engine.AuthInherit
	return workspace.Request{Id: rand.Text(), Auth: defaults.Auth, Options: defaults.Options}, err
}

func (d *Desk) startingPoint(a saveArguments, files workspace.Collection) (revision, error) {
	if a.ID != "" {
		existing := ownRequest(files, a.ID)
		if existing.Id == "" {
			return revision{}, fmt.Errorf("There is no request with the id %q. Leave id out to create a request.", a.ID)
		}
		if existing.IsLink() {
			return revision{}, fmt.Errorf("The request %q is a link to the request with the id %q. Change that request instead.", existing.Name, existing.LinkedTo)
		}
		return revision{original: existing, request: existing}, nil
	}
	if a.Name == nil || !hasText(*a.Name) || a.URL == nil || !hasText(*a.URL) {
		return revision{}, errors.New("A new request needs a name and a url.")
	}
	blank, err := d.blankRequest()
	return revision{request: blank, created: true}, err
}

const responseDescent = "$.."

var responseRoots = []string{"res", "$.res", "$['res']", `$["res"]`}

func readsResponse(expression string) bool {
	trimmed := strings.TrimSpace(expression)
	return strings.HasPrefix(trimmed, responseDescent) || slices.ContainsFunc(responseRoots, func(root string) bool {
		return trimmed == root || strings.HasPrefix(trimmed, root+".") || strings.HasPrefix(trimmed, root+"[")
	})
}

func checkAssertions(assertions []assertion) error {
	for _, candidate := range assertions {
		if !slices.Contains(assertionOperators, candidate.Operator) {
			return fmt.Errorf("%q is not an assertion operator; use one of %s.", candidate.Operator, strings.Join(assertionOperators, ", "))
		}
		if !hasText(candidate.Expression) {
			return errors.New("Every assertion needs an expression such as res.status or res.body.id.")
		}
		if !readsResponse(candidate.Expression) {
			return fmt.Errorf("%q does not start at the response. Start it with res, such as res.status, res.body.id or res.body[0].id, or search the whole response with $..id.", candidate.Expression)
		}
	}
	return nil
}

func (r *revision) headers(headers *map[string]string) error {
	if headers == nil {
		return nil
	}
	entries := headerEntries(*headers)
	if name, found := literalCredential(entries); found {
		return fmt.Errorf("Not saved: the %s header holds a literal credential. Keep the credential in an environment variable and reference it, for example \"Bearer {{token}}\".", name)
	}
	for _, header := range entries {
		r.supplied = append(r.supplied, header.Key, header.Value)
	}
	rows, err := headerRows(entries)
	r.request.Headers = rows
	return err
}

func (r *revision) assertions(assertions *[]assertion) error {
	if assertions == nil {
		return nil
	}
	if err := checkAssertions(*assertions); err != nil {
		return err
	}
	enabled := make([]assertion, 0, len(*assertions))
	for _, candidate := range *assertions {
		candidate.Enabled = true
		enabled = append(enabled, candidate)
		r.supplied = append(r.supplied, candidate.Expression, candidate.Value)
	}
	encoded, err := json.Marshal(enabled)
	r.request.Assertions = string(encoded)
	return err
}

func checkExtractor(candidate extractor) error {
	switch {
	case !engine.IsVariableName(candidate.Name):
		return fmt.Errorf("%q is not a variable name: a name is not empty, has no } and does not start or end with a space.", candidate.Name)
	case !slices.Contains(extractorSources, candidate.Source):
		return fmt.Errorf("%q is not an extractor source; use one of %s.", candidate.Source, strings.Join(extractorSources, ", "))
	case candidate.Source != "status" && !hasText(candidate.Expression):
		return fmt.Errorf("The extractor for %q needs an expression: a JSONPath such as $.token for body, or a header or cookie name.", candidate.Name)
	}
	return nil
}

func (r *revision) extractors(extractors *[]extractor) error {
	if extractors == nil {
		return nil
	}
	enabled := make([]extractor, 0, len(*extractors))
	for _, candidate := range *extractors {
		if err := checkExtractor(candidate); err != nil {
			return err
		}
		candidate.Enabled = true
		enabled = append(enabled, candidate)
		r.supplied = append(r.supplied, candidate.Name, candidate.Expression)
	}
	r.request.Extractors = ""
	if len(enabled) == 0 {
		return nil
	}
	encoded, err := json.Marshal(enabled)
	r.request.Extractors = string(encoded)
	return err
}

func (r *revision) tags(tags *[]string) {
	if tags == nil {
		return
	}
	r.request.Tags = workspace.NormalizeTags(*tags)
	r.supplied = append(r.supplied, r.request.Tags...)
}

func (r *revision) apply(arguments saveArguments) error {
	r.text(&r.request.Name, arguments.Name)
	r.text(&r.request.Description, arguments.Description)
	r.tags(arguments.Tags)
	r.text(&r.request.URL, arguments.URL)
	r.text(&r.request.Body, arguments.Body)
	if arguments.Method != nil {
		r.request.Method = methodOrDefault(*arguments.Method)
	}
	if arguments.BodyType != nil {
		r.request.BodyType = *arguments.BodyType
	}
	if r.request.Method == "" {
		r.request.Method = methodOrDefault("")
	}
	if err := r.headers(arguments.Headers); err != nil {
		return err
	}
	if err := r.extractors(arguments.Extractors); err != nil {
		return err
	}
	return r.assertions(arguments.Assertions)
}

func (r revision) check() error {
	if !slices.Contains(textBodyTypes, r.request.BodyType) && r.request.BodyType != "" {
		return fmt.Errorf("Not saved: requests with a %s body carry files and are edited in the Gostman app.", r.request.BodyType)
	}
	if !hasText(r.request.Name) || !hasText(r.request.URL) {
		return errors.New("A request needs a name and a url.")
	}
	return nil
}

func labelled(label string) string {
	if hidden, found := strings.CutPrefix(label, hiddenPrefix); found {
		return fmt.Sprintf("a credential that Gostman keeps hidden (%s)", hidden)
	}
	return fmt.Sprintf("the value of the variable %q", label)
}

func leak(label string) error {
	if strings.HasPrefix(label, hiddenPrefix) {
		return fmt.Errorf("Not saved: it contains %s. Keep it in an environment variable and write {{name}} where it belongs.", labelled(label))
	}
	return fmt.Errorf("Not saved: it contains %s. Write {{%s}} in its place so the value stays out of the workspace files.", labelled(label), label)
}

func refuseFileReads(supplied []string) error {
	if slices.ContainsFunc(supplied, engine.ReadsFiles) {
		return errors.New("Not saved: {{$file(...)}} reads files on this computer, so only a person can add it.")
	}
	return nil
}

func refuseCommands(request workspace.Request, arguments saveArguments) error {
	if mcpclient.IsCommand(request.URL) && (arguments.URL != nil || arguments.Headers != nil) {
		return errors.New("Not saved: a stdio: address runs a command on this computer, so only a person sets its command and environment, in the Gostman app.")
	}
	return nil
}

func refuseRawSockets(request workspace.Request, arguments saveArguments) error {
	if engine.IsRawMethod(request.Method) && (arguments.Method != nil || arguments.URL != nil || arguments.Body != nil || arguments.BodyType != nil) {
		return errors.New("Not saved: TCP, UDP and NATS requests open network connections on this computer, so only a person sets them, in the Gostman app.")
	}
	return nil
}

func (d *Desk) refuseSecrets(supplied []string) error {
	for _, text := range supplied {
		if label, found := d.client.guard.Find(text); found {
			return leak(label)
		}
	}
	return nil
}

func refuseLookalikeRequest(arguments saveArguments, request workspace.Request) error {
	draft := workspace.Request{Name: request.Name, BodyType: request.BodyType}
	if arguments.URL != nil {
		draft.URL = request.URL
	}
	if arguments.Headers != nil {
		draft.Headers = request.Headers
	}
	if arguments.Body != nil {
		draft.Body = request.Body
	}
	report := scan.Scan(workspace.Collection{Requests: []workspace.Request{draft}}, scan.Options{})
	if len(report.Findings) == 0 {
		return nil
	}
	finding := report.Findings[0]
	return fmt.Errorf("Not saved: the %s looks like a credential (%s). Keep it in a variable the developer sets and write {{name}} in its place.", finding.Location.Field, finding.Reason)
}

func folderSegments(path string) ([]string, error) {
	var segments []string
	for _, segment := range strings.Split(path, folderDivider) {
		segment = strings.TrimSpace(segment)
		if segment == "" {
			continue
		}
		if segment == "." || segment == ".." || strings.Contains(segment, fileDivider) {
			return nil, fmt.Errorf("%q is not a folder name. A folder path names folders inside the workspace, such as auth/tokens.", segment)
		}
		segments = append(segments, segment)
	}
	return segments, nil
}

func childFolder(folders []workspace.Folder, parentID, name string) (workspace.Folder, bool) {
	for _, folder := range folders {
		if folder.ParentId == parentID && folder.Name == name {
			return folder, true
		}
	}
	return workspace.Folder{}, false
}

func growFolders(folders []workspace.Folder, segments []string) ([]workspace.Folder, string, bool) {
	grown := append([]workspace.Folder{}, folders...)
	parentID := ""
	for _, name := range segments {
		folder, found := childFolder(grown, parentID, name)
		if !found {
			folder = workspace.Folder{Id: rand.Text(), Name: name, ParentId: parentID}
			grown = append(grown, folder)
		}
		parentID = folder.Id
	}
	return grown, parentID, len(grown) > len(folders)
}

type folderPlan struct {
	segments []string
	folders  []workspace.Folder
	parentID string
	grown    bool
}

func (d *Desk) planFolders(existing []workspace.Folder, path string) (folderPlan, error) {
	segments, err := folderSegments(path)
	if err != nil {
		return folderPlan{}, err
	}
	if err := d.refuseSecrets(segments); err != nil {
		return folderPlan{}, err
	}
	folders, parentID, grown := growFolders(existing, segments)
	return folderPlan{segments: segments, folders: folders, parentID: parentID, grown: grown}, nil
}

func (d *Desk) place(current scene, change *revision, path *string) error {
	if path == nil {
		return nil
	}
	plan, err := d.planFolders(current.files.Folders, *path)
	if err != nil {
		return err
	}
	change.request.FolderId, change.request.SortOrder = plan.parentID, 0
	if !plan.grown {
		return nil
	}
	return d.files.SaveFolders(plan.folders)
}

func folderPaths(folders []workspace.Folder) func(string) string {
	names := map[string]workspace.Folder{}
	for _, folder := range folders {
		names[folder.Id] = folder
	}
	return func(id string) string {
		var path []string
		visited := map[string]bool{}
		for folder, found := names[id]; found && !visited[folder.Id]; folder, found = names[folder.ParentId] {
			visited[folder.Id] = true
			path = append([]string{folder.Name}, path...)
		}
		return strings.Join(path, folderDivider)
	}
}

func (d *Desk) folderPath(id string) string {
	return folderPaths(d.files.Collection().Folders)(id)
}

func (d *Desk) refuseStaleRequest(change revision, supplied string) (string, error) {
	if change.created {
		return "", nil
	}
	before, err := d.currentRequestRevision(change.request.Id)
	if err != nil {
		return "", err
	}
	label := fmt.Sprintf("The request %q", change.original.Name)
	return before, d.checkRevision(workspace.ChangeRequest, change.request.Id, label, supplied, before)
}

func (d *Desk) saveRequest(_ context.Context, current scene, arguments saveArguments) (saved, error) {
	change, err := d.startingPoint(arguments, current.files)
	if err != nil {
		return saved{}, err
	}
	before, err := d.refuseStaleRequest(change, arguments.Revision)
	if err != nil {
		return saved{}, err
	}
	if err := change.apply(arguments); err != nil {
		return saved{}, err
	}
	if err := change.check(); err != nil {
		return saved{}, err
	}
	if err := refuseFileReads(change.supplied); err != nil {
		return saved{}, err
	}
	if err := refuseCommands(change.request, arguments); err != nil {
		return saved{}, err
	}
	if err := refuseRawSockets(change.request, arguments); err != nil {
		return saved{}, err
	}
	if err := d.refuseSecrets(change.supplied); err != nil {
		return saved{}, err
	}
	if err := refuseLookalikeRequest(arguments, change.request); err != nil {
		return saved{}, err
	}
	if err := d.place(current, &change, arguments.Folder); err != nil {
		return saved{}, err
	}
	if change.created || redirected(change.original, change.request) || addsPlaceholders(change.original, change.request) {
		if err := d.files.MarkAgentAuthored(change.request.Id); err != nil {
			return saved{}, err
		}
	}
	if err := d.files.SaveRequests([]workspace.Request{change.request}); err != nil {
		return saved{}, err
	}
	request := change.request
	after, err := d.requestRevision(request.Id)
	if err != nil {
		return saved{}, err
	}
	result := saved{ID: request.Id, Name: request.Name, Folder: d.folderPath(request.FolderId), Created: change.created, Revision: after}
	if change.created || after != before {
		result.Note = d.record(changeOf(workspace.ChangeRequest, request.Name, request.Id, change.created))
	}
	return result, nil
}
