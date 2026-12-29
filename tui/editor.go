package tui

import (
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strings"

	"github.com/charmbracelet/bubbles/textarea"
	"github.com/charmbracelet/bubbles/textinput"
	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type editField int

const (
	fieldMethod editField = iota
	fieldURL
	fieldHeaders
	fieldBody
)

const (
	labelWidth       = 10
	fixedEditRows    = 3
	headerShare      = 3
	defaultBodyLabel = "auto"
	noLimit          = 0
)

var httpMethods = []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete, http.MethodHead, http.MethodOptions, engine.MethodQuery}

var errLinked = errors.New("this request is a link to another request: edit the original")

type draft struct {
	method  *string
	url     *string
	headers *string
	body    *string
}

type editor struct {
	id          string
	bodyType    string
	methods     []string
	method      int
	methodBase  int
	url         textinput.Model
	headers     textarea.Model
	body        textarea.Model
	fields      []editField
	focus       int
	headersBase string
	headerRows  []headerRow
	bodyBase    string
	bodyCRLF    bool
	urlBase     string
	skipped     string
}

func (d draft) apply(request workspace.Request) workspace.Request {
	if d.method != nil {
		request.Method = *d.method
	}
	if d.url != nil {
		request.URL = *d.url
	}
	if d.headers != nil {
		request.Headers = *d.headers
	}
	if d.body != nil {
		request.Body = *d.body
	}
	return request
}

func findStored(root, id string) (*workspace.Workspace, workspace.Request, error) {
	files, err := workspace.Open(root)
	if err != nil {
		return nil, workspace.Request{}, fmt.Errorf("cannot open the workspace: %w", err)
	}
	for _, request := range files.Collection().Requests {
		if request.Id == id {
			return files, request, nil
		}
	}
	return nil, workspace.Request{}, fmt.Errorf("request %s was not found in the workspace", id)
}

func persist(root, id string, changes draft) error {
	files, stored, err := findStored(root, id)
	if err != nil {
		return err
	}
	if stored.IsLink() {
		return errLinked
	}
	return files.SaveRequests([]workspace.Request{changes.apply(stored)})
}

func saveCommand(root, id string, changes draft) tea.Cmd {
	return func() tea.Msg {
		return savedMsg{ID: id, Err: persist(root, id, changes)}
	}
}

func methodChoices(current string) ([]string, int) {
	choices := slices.Clone(httpMethods)
	index := slices.Index(choices, current)
	if index < 0 {
		choices = append([]string{current}, choices...)
		index = 0
	}
	return choices, index
}

func newURLInput(text string) textinput.Model {
	input := textinput.New()
	input.Prompt = ""
	input.CharLimit = noLimit
	input.SetValue(text)
	return input
}

func newArea(text string) textarea.Model {
	area := textarea.New()
	area.Prompt = ""
	area.ShowLineNumbers = false
	area.MaxHeight = noLimit
	area.CharLimit = noLimit
	area.FocusedStyle.CursorLine = lipgloss.NewStyle()
	area.SetValue(text)
	return area
}

func newEditor(stored workspace.Request, kind string) editor {
	e := editor{id: stored.Id, bodyType: stored.BodyType, fields: []editField{fieldMethod, fieldURL}}
	e.methods, e.method = methodChoices(stored.Method)
	e.methodBase = e.method
	e.url = newURLInput(stored.URL)
	e.urlBase = e.url.Value()
	e.headers, e.body = newArea(""), newArea("")
	if kind != "" {
		e.skipped = fmt.Sprintf("headers and body are not edited for %s requests, only method and URL", kind)
		return e.focusedOn(0)
	}
	return e.withHeaders(stored.Headers).withBody(stored.Body).focusedOn(0)
}

func (e editor) withHeaders(text string) editor {
	rows, err := decodeHeaderRows(text)
	if err != nil || !survivesEditor(rows) {
		e.skipped = "headers are not a plain list of rows and are left as they are"
		return e
	}
	e.headers = newArea(headerEditorText(rows))
	e.headerRows = rows
	e.headersBase = e.headers.Value()
	e.fields = append(e.fields, fieldHeaders)
	return e
}

func (e editor) withBody(text string) editor {
	e.bodyCRLF = strings.Contains(text, "\r\n")
	e.body = newArea(strings.ReplaceAll(text, "\r\n", "\n"))
	e.bodyBase = e.body.Value()
	e.fields = append(e.fields, fieldBody)
	return e
}

func (e editor) has(field editField) bool {
	return slices.Contains(e.fields, field)
}

func (e editor) focusedOn(index int) editor {
	e.url.Blur()
	e.headers.Blur()
	e.body.Blur()
	e.focus = index
	switch e.fields[index] {
	case fieldURL:
		_ = e.url.Focus()
	case fieldHeaders:
		_ = e.headers.Focus()
	case fieldBody:
		_ = e.body.Focus()
	}
	return e
}

func (e editor) moved(step int) editor {
	return e.focusedOn((e.focus + step + len(e.fields)) % len(e.fields))
}

func (e editor) cycled(step int) editor {
	e.method = (e.method + step + len(e.methods)) % len(e.methods)
	return e
}

func (e editor) update(key tea.KeyMsg) editor {
	switch e.fields[e.focus] {
	case fieldMethod:
		return e.cycledByKey(key.String())
	case fieldURL:
		e.url, _ = e.url.Update(key)
	case fieldHeaders:
		e.headers, _ = e.headers.Update(key)
	case fieldBody:
		e.body, _ = e.body.Update(key)
	}
	return e
}

func (e editor) cycledByKey(name string) editor {
	switch name {
	case "left":
		return e.cycled(-1)
	case "right":
		return e.cycled(1)
	}
	return e
}

func (e editor) modified() bool {
	return e.method != e.methodBase || e.url.Value() != e.urlBase ||
		(e.has(fieldHeaders) && e.headers.Value() != e.headersBase) ||
		(e.has(fieldBody) && e.body.Value() != e.bodyBase)
}

func (e editor) draft() (draft, error) {
	var changes draft
	if e.method != e.methodBase {
		method := e.methods[e.method]
		changes.method = &method
	}
	if e.url.Value() != e.urlBase {
		url := strings.TrimSpace(e.url.Value())
		changes.url = &url
	}
	if e.has(fieldHeaders) && e.headers.Value() != e.headersBase {
		encoded, err := encodeHeaderRows(carryMarks(parseHeaderEditor(e.headers.Value()), e.headerRows))
		if err != nil {
			return draft{}, err
		}
		changes.headers = &encoded
	}
	if e.has(fieldBody) && e.body.Value() != e.bodyBase {
		text := e.body.Value()
		if e.bodyCRLF {
			text = strings.ReplaceAll(text, "\n", "\r\n")
		}
		changes.body = &text
	}
	return changes, nil
}

func (e editor) areaHeights(height int) (int, int) {
	headers, body := e.has(fieldHeaders), e.has(fieldBody)
	areas := 0
	for _, present := range []bool{headers, body} {
		if present {
			areas++
		}
	}
	free := max(areas, height-fixedEditRows-areas)
	switch {
	case headers && body:
		share := max(1, free/headerShare)
		return share, max(1, free-share)
	case headers:
		return free, 0
	}
	return 0, free
}

func (e editor) resized(width, height int) editor {
	e.url.Width = max(1, width-labelWidth-1)
	headerHeight, bodyHeight := e.areaHeights(height)
	e.headers.SetWidth(width)
	e.body.SetWidth(width)
	e.headers.SetHeight(headerHeight)
	e.body.SetHeight(bodyHeight)
	return e
}

func (e editor) label(field editField, text string) string {
	marker, style := "  ", dim
	if e.fields[e.focus] == field {
		marker, style = "> ", accent
	}
	return style.Render(fmt.Sprintf("%s%-*s", marker, labelWidth-len(marker), text))
}

func (e editor) methodRow() string {
	method := e.methods[e.method]
	return e.label(fieldMethod, "Method") + "< " + methodStyle(method).Render(clean(method)) + " >"
}

func (e editor) bodyLabel() string {
	if e.bodyType == "" {
		return defaultBodyLabel
	}
	return clean(e.bodyType)
}

func (e editor) rows() []string {
	rows := []string{e.methodRow(), e.label(fieldURL, "URL") + e.url.View()}
	if e.has(fieldHeaders) {
		rows = append(rows, e.label(fieldHeaders, "Headers")+dim.Render("one Name: value per line, a leading # disables it"), e.headers.View())
	}
	if e.has(fieldBody) {
		rows = append(rows, e.label(fieldBody, "Body")+dim.Render("("+e.bodyLabel()+")"), e.body.View())
	}
	return append(rows, dim.Render(e.skipped))
}

func (e editor) view(width, height int) string {
	return block(strings.Split(strings.Join(e.resized(width, height).rows(), "\n"), "\n"), width, height)
}
