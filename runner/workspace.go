package runner

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/workspace"
)

const SetupHint = `create one with "gostman init", or import a collection with "gostman import <file> --out <folder>"`

func LoadWorkspace(root string) (Collection, error) {
	state, err := workspace.Inspect(root)
	if err != nil {
		return Collection{}, fmt.Errorf("cannot read the workspace: %w", err)
	}
	if state != workspace.Existing {
		return Collection{}, fmt.Errorf("%w; %s", workspace.NotWorkspace(root), SetupHint)
	}
	files, err := workspace.Open(root)
	if err != nil {
		return Collection{}, fmt.Errorf("cannot read the workspace: %w", err)
	}
	problems, flowProblems := splitProblems(files.Problems())
	if len(problems) > 0 {
		return Collection{}, unreadableFiles(problems)
	}
	network, err := files.Network()
	if err != nil {
		return Collection{}, err
	}
	stored := files.Collection()
	collection, err := FromWorkspace(stored)
	collection.Network, collection.Root = network.Files(), root
	collection.Files = requestFiles(files, stored)
	collection.Doubts = append(noteLines(files.Notes()), vet(stored.Requests, collection.Files)...)
	for _, problem := range flowProblems {
		collection.Warnings = append(collection.Warnings, "flow file skipped: "+problem.String())
	}
	return WithFolderFiles(collection, files), err
}

func requestFiles(files *workspace.Workspace, stored workspace.Collection) map[string]string {
	paths := make(map[string]string, len(stored.Requests))
	for _, request := range stored.Requests {
		if path, found := files.FilePath(workspace.TargetRequest, request.Id); found {
			paths[request.Id] = path
		}
	}
	return paths
}

func noteLines(notes []workspace.Problem) []string {
	lines := make([]string, len(notes))
	for index, note := range notes {
		lines[index] = note.String()
	}
	return lines
}

func WithFolderFiles(collection Collection, files *workspace.Workspace) Collection {
	collection.DotEnv = files.DotEnv()
	modules, err := workspace.ReadScriptModules(files.Root())
	if err != nil {
		collection.Warnings = append(collection.Warnings, "script files were not loaded, so require() of a local file fails: "+err.Error())
		return collection
	}
	collection.Modules = modules
	return collection
}

func splitProblems(all []workspace.Problem) ([]workspace.Problem, []workspace.Problem) {
	var requests, flows []workspace.Problem
	for _, problem := range all {
		if workspace.IsFlowFile(problem.Path) {
			flows = append(flows, problem)
			continue
		}
		requests = append(requests, problem)
	}
	return requests, flows
}

func unreadableFiles(problems []workspace.Problem) error {
	lines := make([]string, len(problems))
	for i, problem := range problems {
		lines[i] = "  " + problem.String()
	}
	return fmt.Errorf("these workspace files could not be read, so their requests would be skipped. Fix them and try again:\n%s", strings.Join(lines, "\n"))
}

func FromWorkspace(stored workspace.Collection) (Collection, error) {
	requests := make([]json.RawMessage, len(stored.Requests))
	for index, request := range stored.Requests {
		encoded, err := json.Marshal(request)
		if err != nil {
			return Collection{}, err
		}
		requests[index] = encoded
	}
	folders := make([]Folder, len(stored.Folders))
	for index, folder := range stored.Folders {
		folders[index] = Folder{ID: folder.Id, Name: folder.Name, ParentID: folder.ParentId, SortOrder: folder.SortOrder, Variables: folder.Variables, Tags: folder.Tags, Settings: folder.Settings, CollectionVariables: folder.CollectionVariables, CollectionVariablesMeta: folder.CollectionVariablesMeta}
	}
	return Collection{
		Requests:      requests,
		Folders:       folders,
		Environments:  stored.Environments,
		Variables:     stored.Variables,
		VariablesMeta: stored.VariablesMeta,
		Settings:      stored.Settings,
		SharedOrder:   stored.SharedOrder,
		Flows:         stored.Flows,
	}, nil
}

func (c Collection) Stored() (workspace.Collection, error) {
	requests := make([]workspace.Request, len(c.Requests))
	for index, raw := range c.Requests {
		if err := json.Unmarshal(raw, &requests[index]); err != nil {
			return workspace.Collection{}, err
		}
	}
	folders := make([]workspace.Folder, len(c.Folders))
	for index, folder := range c.Folders {
		folders[index] = workspace.Folder{Id: folder.ID, Name: folder.Name, ParentId: folder.ParentID, SortOrder: folder.SortOrder, Variables: folder.Variables, Tags: folder.Tags, Settings: folder.Settings, CollectionVariables: folder.CollectionVariables, CollectionVariablesMeta: folder.CollectionVariablesMeta}
	}
	return workspace.Collection{
		Requests:      requests,
		Folders:       folders,
		Environments:  c.Environments,
		Variables:     c.Variables,
		VariablesMeta: c.VariablesMeta,
		Settings:      c.Settings,
		SharedOrder:   c.SharedOrder,
		Flows:         c.Flows,
	}, nil
}
