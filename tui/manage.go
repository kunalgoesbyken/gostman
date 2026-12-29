package tui

import (
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine/dynamic"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	newRequestTitle    = "New request name"
	renameRequestTitle = "Rename request"
	errNoName          = "give the request a name"
	editableHint       = "no requests yet: press n to add one, or import a collection with gostman import <file> --out <folder>"
	readOnlyHint       = "no requests here, and this source is read-only: gostman import <path> --out <folder> makes a workspace you can edit"
)

type managedMsg struct {
	id   string
	note string
	err  error
}

type askOverlay struct {
	title   string
	input   queryInput
	submit  func(text string) appStep
	problem string
	done    bool
}

func newAsk(title, text string, submit func(string) appStep) askOverlay {
	return askOverlay{title: title, input: queryInput{text: text}, submit: submit}
}

func (o askOverlay) update(msg tea.KeyMsg) (overlay, appStep) {
	switch msg.String() {
	case "esc":
		o.done = true
		return o, nil
	case "enter":
		name := strings.TrimSpace(o.input.text)
		if name == "" {
			o.problem = errNoName
			return o, nil
		}
		o.done = true
		return o, o.submit(name)
	}
	input, edited := o.input.edit(msg)
	if edited {
		o.input, o.problem = input, ""
	}
	return o, nil
}

func (o askOverlay) view(width, height int) string {
	inner, _ := panelArea(width, height)
	rows := []string{bold.Render(o.title), "", accent.Render(promptMark) + clean(o.input.text) + accent.Render(caret)}
	if o.problem != "" {
		rows = append(rows, "", bad.Render(o.problem))
	}
	return panelBox(wrapRows(rows, inner), inner)
}

const promptMark = "> "

func (o askOverlay) keys() string { return "type a name  enter accept  esc cancel" }

func (o askOverlay) closed() bool { return o.done }

func (a app) emptyHint() string {
	if a.config.Editable {
		return editableHint
	}
	return readOnlyHint
}

func (a app) refuseReadOnly() (app, bool) {
	if a.config.Editable {
		return a, false
	}
	a.status = readOnlyNotice
	return a, true
}

func (a app) folderOfCursor() string {
	row, ok := a.tree.current()
	switch {
	case !ok:
		return ""
	case row.isFolder():
		return row.folder
	}
	return a.tree.listed[row.listed].Request.FolderID
}

func (a app) askNewRequest() (tea.Model, tea.Cmd) {
	if next, refused := a.refuseReadOnly(); refused {
		return next, nil
	}
	root, folder := a.config.Root, a.folderOfCursor()
	a.overlay = newAsk(newRequestTitle, "", func(name string) appStep {
		return func(a app) (app, tea.Cmd) { return a, createCommand(root, folder, name) }
	})
	return a, nil
}

func (a app) askRenameRequest() (tea.Model, tea.Cmd) {
	if next, refused := a.refuseReadOnly(); refused {
		return next, nil
	}
	listed, ok := a.tree.selected()
	if !ok {
		a.status = noRequestToCopy
		return a, nil
	}
	root, id := a.config.Root, listed.Request.ID
	a.overlay = newAsk(renameRequestTitle, listed.Request.Name, func(name string) appStep {
		return func(a app) (app, tea.Cmd) { return a, renameCommand(root, id, name) }
	})
	return a, nil
}

func (a app) askDeleteRequest() (tea.Model, tea.Cmd) {
	if next, refused := a.refuseReadOnly(); refused {
		return next, nil
	}
	listed, ok := a.tree.selected()
	if !ok {
		a.status = noRequestToCopy
		return a, nil
	}
	root, id := a.config.Root, listed.Request.ID
	a.overlay = newConfirm("Delete "+clean(listed.Request.Name)+"? The file is removed from the workspace.", func(a app) (app, tea.Cmd) {
		return a, deleteCommand(root, id)
	})
	return a, nil
}

func createCommand(root, folder, name string) tea.Cmd {
	return func() tea.Msg {
		files, err := workspace.Open(root)
		if err != nil {
			return managedMsg{err: err}
		}
		request := workspace.DefaultRequest()
		request.Id, request.Name, request.FolderId = dynamic.NewGUID(), name, folder
		if err := files.SaveRequests([]workspace.Request{request}); err != nil {
			return managedMsg{err: err}
		}
		return managedMsg{id: request.Id, note: "created " + clean(name)}
	}
}

func renameCommand(root, id, name string) tea.Cmd {
	return func() tea.Msg {
		files, stored, err := findStored(root, id)
		if err == nil && stored.IsLink() {
			err = errLinked
		}
		if err != nil {
			return managedMsg{err: err}
		}
		stored.Name = name
		if err := files.SaveRequests([]workspace.Request{stored}); err != nil {
			return managedMsg{err: err}
		}
		return managedMsg{id: id, note: "renamed to " + clean(name)}
	}
}

func deleteCommand(root, id string) tea.Cmd {
	return func() tea.Msg {
		files, _, err := findStored(root, id)
		if err == nil {
			err = files.DeleteRequests([]string{id})
		}
		if err != nil {
			return managedMsg{err: err}
		}
		return managedMsg{note: "deleted"}
	}
}

func (a app) finishManaged(msg managedMsg) (tea.Model, tea.Cmd) {
	if msg.err != nil {
		a.status = clean(msg.err.Error())
		return a, nil
	}
	a.status = msg.note
	a.selectAfter = msg.id
	return a.startReload()
}
