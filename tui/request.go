package tui

import (
	"fmt"
	"slices"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

type savedMsg struct {
	ID  string
	Err error
}

type paneMode int

const (
	modeReading paneMode = iota
	modeEditing
)

const modifiedNotice = "[modified] ctrl+s saves, esc asks before discarding"

const readOnlyNotice = "read-only: Bruno/OpenCollection and export files are not edited here, gostman import <path> --out <folder> makes a workspace you can edit"

var (
	plainBodyTypes = []string{"", engine.BodyNone, engine.BodyJSON, engine.BodyText, engine.BodyXML, engine.BodySOAP}
	socketSchemes  = []string{"ws://", "wss://", "mqtt://", "mqtts://"}
)

type requestPane struct {
	editable bool
	root     string
	current  runner.Request
	mode     paneMode
	scroll   int
	notice   string
	edit     editor
	size     *extent
	scope    func(runner.Request) variableSet
}

func newRequestPane(editable bool, root string) requestPane {
	return requestPane{editable: editable, root: root, size: &extent{}}
}

func (p requestPane) withScope(scope func(runner.Request) variableSet) requestPane {
	p.scope = scope
	return p
}

func (p requestPane) variables() variableSet {
	if p.scope == nil {
		return nil
	}
	return p.scope(p.current)
}

func (p requestPane) show(request runner.Request) requestPane {
	if request.ID != p.current.ID {
		p.scroll = 0
	}
	p.current = request
	p.mode = modeReading
	p.edit = editor{}
	p.notice = ""
	return p
}

func (p requestPane) restyled() requestPane {
	p.notice = ""
	return p
}

func (p requestPane) capturing() bool { return p.mode == modeEditing }

func (p requestPane) modified() bool { return p.mode == modeEditing && p.edit.modified() }

func (p requestPane) discarded() requestPane {
	p.mode, p.edit, p.notice = modeReading, editor{}, ""
	return p
}

func (p requestPane) keys() string {
	if p.mode == modeEditing {
		return "tab/shift+tab field  left/right method  ctrl+e editor  ctrl+s save, then enter sends  esc cancel"
	}
	return "j/k up/down pgup/pgdn scroll  g/G top/bottom  e edit  y curl"
}

func hasSocketScheme(address string) bool {
	lowered := strings.ToLower(strings.TrimSpace(address))
	return slices.ContainsFunc(socketSchemes, func(scheme string) bool { return strings.HasPrefix(lowered, scheme) })
}

func protocolKind(request runner.Request) string {
	switch {
	case request.GrpcMethod != "":
		return "gRPC"
	case request.McpMethod != "" || request.McpTool != "":
		return "MCP"
	case request.SocketProtocol != "" || hasSocketScheme(request.URL):
		return "socket"
	}
	return ""
}

func requestKind(request runner.Request) string {
	if kind := protocolKind(request); kind != "" {
		return kind
	}
	switch {
	case request.GraphqlQuery != "" || strings.EqualFold(request.Method, "graphql"):
		return "GraphQL"
	case request.Method != "" && !slices.Contains(httpMethods, strings.ToUpper(request.Method)):
		return clean(request.Method)
	case !slices.Contains(plainBodyTypes, request.BodyType):
		return clean(request.BodyType)
	}
	return ""
}

func bodyPreview(request runner.Request) (string, string) {
	switch {
	case request.GrpcMethod != "":
		return "gRPC " + request.GrpcMethod, request.GrpcMessage
	case request.McpMethod != "" || request.McpTool != "":
		return "MCP " + strings.TrimSpace(request.McpMethod+" "+request.McpTool), request.McpArguments
	case request.SocketProtocol != "":
		return "socket " + request.SocketProtocol, request.SocketMessages
	case request.GraphqlQuery != "":
		return "graphql", request.GraphqlQuery
	case request.BodyType != "":
		return request.BodyType, request.Body
	case request.Body != "":
		return "raw", request.Body
	}
	return "none", ""
}

func headerSection(text string, vars variableSet) []string {
	rows, err := decodeHeaderRows(text)
	if err != nil {
		raw, _ := firstLines(text, previewLines)
		return append([]string{accent.Render("Headers")}, raw...)
	}
	section := []string{accent.Render(fmt.Sprintf("Headers (%d)", len(rows)))}
	for _, row := range rows {
		line := clean(row.Key) + ": " + clean(row.Value)
		if row.Enabled {
			section = append(section, vars.plain(line))
			continue
		}
		section = append(section, dim.Render(line+"  (disabled)"))
	}
	return section
}

func bodySection(request runner.Request, vars variableSet) []string {
	label, text := bodyPreview(request)
	section := []string{accent.Render("Body") + dim.Render(" ("+clean(label)+")")}
	if text == "" {
		return section
	}
	rows, hidden := firstLines(text, previewLines)
	if request.BodyType == "json" && len(text) <= highlightCapBytes {
		rows = colorJSONWith(rows, vars)
	} else {
		rows = vars.plainRows(rows)
	}
	section = append(section, rows...)
	if hidden > 0 {
		section = append(section, dim.Render(fmt.Sprintf("... %d more lines", hidden)))
	}
	return section
}

func authSection(request runner.Request) string {
	kind := request.Auth.Type
	if kind == "" {
		kind = "none"
	}
	return accent.Render("Auth") + " " + clean(kind)
}

func (p requestPane) readRows() []string {
	request := p.current
	if request.ID == "" {
		return []string{dim.Render("no request selected")}
	}
	vars := p.variables()
	rows := []string{bold.Render(clean(request.Name)), methodStyle(request.Method).Render(clean(request.Method)) + " " + vars.plain(clean(request.URL))}
	if len(request.Tags) > 0 {
		rows = append(rows, dim.Render("tags: "+clean(strings.Join(request.Tags, ", "))))
	}
	rows = append(rows, "")
	rows = append(rows, headerSection(request.Headers, vars)...)
	rows = append(rows, "")
	rows = append(rows, bodySection(request, vars)...)
	return append(rows, "", authSection(request))
}

func (p requestPane) noticeRows() []string {
	switch {
	case p.notice != "":
		return []string{p.notice}
	case p.modified():
		return []string{warn.Render(modifiedNotice)}
	}
	return nil
}

func (p requestPane) view(width, height int) string {
	p.size.width, p.size.height = width, height
	notices := p.noticeRows()
	area := max(0, height-len(notices))
	if p.mode == modeEditing {
		return block(append(strings.Split(p.edit.view(width, area), "\n"), notices...), width, height)
	}
	rows := window(wrapRows(p.readRows(), width), p.scroll, area)
	return block(append(rows, notices...), width, height)
}

func (p requestPane) update(msg tea.Msg) (requestPane, tea.Cmd) {
	switch msg := msg.(type) {
	case savedMsg:
		return p.saved(msg), nil
	case editedMsg:
		return p.edited(msg), nil
	case tea.KeyMsg:
		if p.mode == modeEditing {
			return p.editing(msg)
		}
		return p.reading(msg), nil
	}
	return p, nil
}

func (p requestPane) saved(msg savedMsg) requestPane {
	if p.mode != modeEditing || msg.ID != p.edit.id {
		return p
	}
	if msg.Err != nil {
		p.notice = bad.Render("save failed: " + clean(msg.Err.Error()))
		return p
	}
	p.mode, p.edit, p.notice = modeReading, editor{}, good.Render("saved")
	return p
}

func (p requestPane) reading(key tea.KeyMsg) requestPane {
	name := key.String()
	if name == "e" {
		return p.beginEdit()
	}
	rows := wrapRows(p.readRows(), p.size.width)
	p.scroll = scrolled(p.scroll, name, max(1, p.size.height), len(rows))
	return p
}

func (p requestPane) refuse(text string) requestPane {
	p.notice = warn.Render(clean(text))
	return p
}

func (p requestPane) beginEdit() requestPane {
	if !p.editable {
		return p.refuse(readOnlyNotice)
	}
	if p.current.ID == "" {
		return p.refuse("no request selected")
	}
	_, stored, err := findStored(p.root, p.current.ID)
	if err != nil {
		p.notice = bad.Render(clean(err.Error()))
		return p
	}
	if stored.IsLink() {
		return p.refuse(errLinked.Error())
	}
	p.edit, p.mode, p.notice = newEditor(stored, requestKind(p.current)), modeEditing, ""
	return p
}

func (p requestPane) editing(key tea.KeyMsg) (requestPane, tea.Cmd) {
	switch key.String() {
	case "esc":
		return p.discarded(), nil
	case "ctrl+s":
		return p.save()
	case "ctrl+e":
		return p.external()
	case "tab":
		p.edit = p.edit.moved(1)
		return p, nil
	case "shift+tab":
		p.edit = p.edit.moved(-1)
		return p, nil
	}
	p.edit = p.edit.resized(p.size.width, p.size.height).update(key)
	return p, nil
}

func (p requestPane) save() (requestPane, tea.Cmd) {
	changes, err := p.edit.draft()
	if err != nil {
		p.notice = bad.Render("cannot save: " + clean(err.Error()))
		return p, nil
	}
	p.notice = dim.Render("saving...")
	return p, saveCommand(p.root, p.edit.id, changes)
}
