package tui

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/charmbracelet/lipgloss"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/runner"
)

type tab int

const (
	tabCollections tab = iota
	tabGit
)

type focus int

const (
	focusTree focus = iota
	focusRequest
	focusResponse
	focusCount
)

const (
	treeShare      = 3
	treeShareOf    = 10
	minTreeWidth   = 24
	minWidth       = 20
	minHeight      = 10
	requestShare   = 2
	requestShareOf = 5
	chromeLines    = 2
	borderSize     = 2
)

type sendDoneMsg struct {
	outcome runner.Outcome
}

type reloadedMsg struct {
	stored runner.Collection
	err    error
}

type app struct {
	config       Config
	stored       runner.Collection
	session      *runner.Session
	environments []string
	environment  int
	tab          tab
	focus        focus
	theme        int
	tree         tree
	request      requestPane
	response     responsePane
	git          gitPane
	width        int
	height       int
	status       string
	showHelp     bool
	helpOffset   int
	cancelSend   context.CancelFunc
	overlay      overlay
	history      history
}

func newApp(config Config) (app, error) {
	session, err := runner.NewSession(config.Policy)
	if err != nil {
		return app{}, err
	}
	theme, err := pickTheme(config.Theme)
	if err != nil {
		return app{}, err
	}
	applyTheme(themes[theme].scheme)
	a := app{
		theme:        theme,
		config:       config,
		stored:       config.Stored,
		session:      session,
		environments: environmentNames(config.Stored),
		request:      newRequestPane(config.Editable, config.Root),
		response:     newResponsePane(),
		git:          newGitPane(config.Root, !config.TrustGit),
		history:      newHistory(config.HistoryEntries),
	}
	a.request = a.request.withScope(variableScope(session))
	session.AllowProtected(config.AllowProtected)
	session.Remember(config.Variables)
	if config.Environment != "" {
		a.environment = slices.Index(a.environments, config.Environment)
		if a.environment < 0 {
			return app{}, fmt.Errorf("environment %q not found, available: %s", config.Environment, strings.Join(a.environments, ", "))
		}
	}
	if err := a.enter(); err != nil {
		return app{}, err
	}
	listed, err := session.Catalog(a.stored, "")
	if err != nil {
		return app{}, err
	}
	a.tree = newTree(listed, a.stored.Folders)
	a.status = a.startingStatus()
	return a.showSelected(), nil
}

func environmentNames(stored runner.Collection) []string {
	var names []string
	for _, environment := range stored.Environments {
		if !slices.Contains(names, environment.Name) {
			names = append(names, environment.Name)
		}
	}
	return names
}

func (a app) startingStatus() string {
	var notes []string
	if len(a.stored.Warnings) > 0 {
		notes = append(notes, fmt.Sprintf("%d import warnings, press ? to read them", len(a.stored.Warnings)))
	}
	if a.config.Notice != "" {
		notes = append(notes, a.config.Notice)
	}
	return strings.Join(notes, "; ")
}

func (a app) environmentName() string {
	if len(a.environments) == 0 {
		return ""
	}
	return a.environments[a.environment]
}

func (a app) enter() error {
	return a.session.Enter(a.stored, "", a.environmentName(), a.config.Variables)
}

func (a app) showSelected() app {
	if listed, ok := a.tree.selected(); ok {
		a.request = a.request.show(listed.Request)
	}
	return a
}

func (a app) Init() tea.Cmd {
	return a.git.init()
}

func (a app) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		a.width, a.height = msg.Width, msg.Height
		return a, nil
	case tea.KeyMsg:
		return a.handleKey(msg)
	case sendDoneMsg:
		return a.finishSend(msg)
	case runStepMsg, runFrameMsg:
		return a.runMsg(msg)
	case tea.MouseMsg:
		return a.handleMouse(msg)
	case reloadedMsg:
		return a.finishReload(msg), nil
	case savedMsg:
		return a.finishSave(msg)
	case copiedMsg:
		return a.finishCopy(msg), nil
	case noticeMsg:
		return a.finishNotice(msg), nil
	case editedMsg:
		return a.finishEdit(msg)
	}
	return a.broadcast(msg)
}

func (a app) broadcast(msg tea.Msg) (tea.Model, tea.Cmd) {
	var gitCmd, requestCmd, responseCmd tea.Cmd
	a.git, gitCmd = a.git.update(msg)
	a.request, requestCmd = a.request.update(msg)
	a.response, responseCmd = a.response.update(msg)
	return a, tea.Batch(gitCmd, requestCmd, responseCmd)
}

func (a app) capturing() bool {
	switch {
	case a.overlay != nil:
		return true
	case a.tab == tabGit:
		return a.git.capturing()
	case a.focus == focusRequest:
		return a.request.capturing()
	case a.focus == focusResponse:
		return a.response.capturing()
	}
	return false
}

func (a app) tooSmall() bool {
	return a.width < minWidth || a.height < minHeight
}

func (a app) handleKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	key := msg.String()
	a.status = ""
	if key == "ctrl+c" {
		return a, a.quit()
	}
	if a.tooSmall() {
		return a, nil
	}
	if a.overlay != nil {
		return a.overlayKey(msg)
	}
	if a.showHelp {
		return a.helpKey(key), nil
	}
	if a.capturing() {
		return a.forwardKey(msg)
	}
	if next, cmd, handled := a.handleGlobal(key); handled {
		return next, cmd
	}
	return a.forwardKey(msg)
}

func (a app) helpKey(key string) app {
	page := max(1, a.bodyHeight()-1)
	switch key {
	case "j", "down":
		a.helpOffset++
	case "k", "up":
		a.helpOffset--
	case "pgdown", " ":
		a.helpOffset += page
	case "pgup":
		a.helpOffset -= page
	default:
		a.showHelp, a.helpOffset = false, 0
		return a
	}
	return a.clampHelp()
}

func (a app) clampHelp() app {
	a.helpOffset = max(0, min(a.helpOffset, max(0, len(a.helpLines())-a.bodyHeight())))
	return a
}

func (a app) quit() tea.Cmd {
	if a.cancelSend != nil {
		a.cancelSend()
	}
	if run, ok := a.overlay.(runOverlay); ok {
		run.job.cancel()
	}
	return tea.Quit
}

func (a app) handleGlobal(key string) (tea.Model, tea.Cmd, bool) {
	switch key {
	case "q":
		return a, a.quit(), true
	case "?":
		a.showHelp = true
		return a, nil, true
	case "f1":
		next, cmd := a.switchTab(tabCollections)
		return next, cmd, true
	case "f2":
		next, cmd := a.switchTab(tabGit)
		return next, cmd, true
	case "E":
		next, cmd := a.cycleEnvironment()
		return next, cmd, true
	case "H":
		a.overlay = newHistoryOverlay(a.history)
		return a, nil, a.tab == tabCollections
	case "V":
		a.overlay = newVariablesOverlay(a.environmentName(), a.session.Variables(), a.session.Resolved())
		return a, nil, a.tab == tabCollections
	case "ctrl+p":
		a.overlay = newPalette(a.paletteEntries())
		return a, nil, true
	case "y":
		if a.tab != tabCollections || a.focus == focusResponse {
			return a, nil, false
		}
		if a.cancelSend != nil {
			a.status = "wait for the request to finish, or press esc to cancel it"
			return a, nil, true
		}
		next, cmd := a.copyCurl()
		return next, cmd, true
	case "T":
		return a.cycleTheme(), nil, true
	case "tab":
		return a.cycleFocus(1), nil, a.tab == tabCollections
	case "shift+tab":
		return a.cycleFocus(-1), nil, a.tab == tabCollections
	case "1", "2":
		if a.tab == tabCollections && a.focus == focusResponse {
			return a, nil, false
		}
		next, cmd := a.switchTab(tab(key[0] - '1'))
		return next, cmd, true
	}
	return a, nil, false
}

func (a app) cycleFocus(step int) app {
	a.focus = focus((int(a.focus) + step + int(focusCount)) % int(focusCount))
	return a
}

func (a app) switchTab(target tab) (app, tea.Cmd) {
	if a.tab == target {
		return a, nil
	}
	wasGit := a.tab == tabGit
	a.tab = target
	if wasGit {
		return a, a.reload()
	}
	return a, a.git.init()
}

func (a app) cycleEnvironment() (app, tea.Cmd) {
	if len(a.environments) < 2 {
		a.status = "there is only one environment"
		return a, nil
	}
	return a.setEnvironment((a.environment + 1) % len(a.environments))
}

func (a app) setEnvironment(index int) (app, tea.Cmd) {
	previous := a.environment
	a.environment = index
	if err := a.enter(); err != nil {
		a.environment = previous
		a.status = err.Error()
		return a, nil
	}
	a.status = "environment: " + a.environmentName()
	return a, nil
}

func (a app) forwardKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	if a.tab == tabGit {
		var cmd tea.Cmd
		a.git, cmd = a.git.update(msg)
		return a, cmd
	}
	if msg.String() == "esc" && a.cancelSend != nil && !a.capturing() {
		a.cancelSend()
		return a, nil
	}
	switch a.focus {
	case focusTree:
		return a.treeKey(msg)
	case focusRequest:
		if msg.String() == "enter" && !a.request.capturing() {
			return a.send()
		}
		var cmd tea.Cmd
		a.request, cmd = a.request.update(msg)
		return a, cmd
	}
	var cmd tea.Cmd
	a.response, cmd = a.response.update(msg)
	return a, cmd
}

func (a app) treeKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	key := msg.String()
	if next, handled := a.treeFilterKey(key); handled {
		return next.showSelected(), nil
	}
	if key == "enter" {
		if row, ok := a.tree.current(); ok && row.isFolder() {
			a.tree = a.tree.toggle()
			return a, nil
		}
		return a.send()
	}
	if key == "R" {
		return a.startRun()
	}
	if key == "e" {
		if _, ok := a.tree.selected(); !ok {
			return a, nil
		}
		a.focus = focusRequest
		var cmd tea.Cmd
		a.request, cmd = a.request.update(msg)
		return a, cmd
	}
	a.tree = a.tree.update(msg, a.bodyHeight()-borderSize)
	return a.showSelected(), nil
}

func (a app) send() (tea.Model, tea.Cmd) {
	listed, ok := a.tree.selected()
	if !ok {
		return a, nil
	}
	if a.cancelSend != nil {
		a.status = "a request is already being sent, press esc to cancel it"
		return a, nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	a.cancelSend = cancel
	var frames tea.Cmd
	a.response, frames = a.response.sending()
	a.status = "sending " + clean(listed.Request.Name)
	session := a.session
	return a, tea.Batch(frames, func() tea.Msg {
		outcome := session.Send(ctx, listed.Request, listed.Folder, nil)
		return sendDoneMsg{outcome: outcome}
	})
}

func (a app) finishSend(msg sendDoneMsg) (tea.Model, tea.Cmd) {
	a.cancelSend = nil
	a.status = ""
	a.history = a.history.add(msg.outcome, time.Now())
	return a.reopen(msg.outcome)
}

func (a app) reopen(outcome runner.Outcome) (app, tea.Cmd) {
	if outcome.Result.Error != "" && outcome.Response.StatusCode == 0 {
		a.response = a.response.fail(outcome.Result.Error)
		return a, nil
	}
	var frames tea.Cmd
	a.response, frames = a.response.show(outcome)
	return a, frames
}

func (a app) reload() tea.Cmd {
	path := a.config.Source
	return func() tea.Msg {
		stored, err := loader.Load(path)
		return reloadedMsg{stored: stored, err: err}
	}
}

func (a app) finishReload(msg reloadedMsg) app {
	if msg.err != nil {
		a.status = "could not reload: " + msg.err.Error()
		return a
	}
	a.stored = msg.stored
	a.environments = environmentNames(a.stored)
	a.environment = max(0, min(a.environment, len(a.environments)-1))
	if err := a.enter(); err != nil {
		a.status = err.Error()
		return a
	}
	listed, err := a.session.Catalog(a.stored, "")
	if err != nil {
		a.status = err.Error()
		return a
	}
	a.tree = a.tree.withListed(listed, a.stored.Folders)
	return a.showSelected()
}

func (a app) finishSave(msg savedMsg) (tea.Model, tea.Cmd) {
	next, cmd := a.broadcast(msg)
	updated := next.(app)
	if msg.Err != nil {
		updated.status = "save failed: " + msg.Err.Error()
		return updated, cmd
	}
	updated.status = "saved"
	return updated, tea.Batch(cmd, updated.reload())
}

func (a app) bodyHeight() int {
	return max(1, a.height-chromeLines)
}

func (a app) View() string {
	if a.width == 0 || a.height == 0 {
		return ""
	}
	if a.tooSmall() {
		return block([]string{"terminal too small"}, a.width, a.height)
	}
	body := a.withOverlay(a.body())
	return lipgloss.JoinVertical(lipgloss.Left, a.header(), body, a.footer())
}

func (a app) body() string {
	switch {
	case a.showHelp:
		return block(window(a.helpLines(), a.helpOffset, a.bodyHeight()), a.width, a.bodyHeight())
	case a.tab == tabGit:
		return a.git.view(a.width, a.bodyHeight())
	}
	return a.collections()
}

func (a app) collections() string {
	l := a.layout()
	var rendered [focusCount]string
	for owner, area := range l.panes {
		rendered[owner] = a.pane(a.paneContent(focus(owner), area.inner()), area, focus(owner))
	}
	right := lipgloss.JoinVertical(lipgloss.Left, rendered[focusRequest], rendered[focusResponse])
	return lipgloss.JoinHorizontal(lipgloss.Top, rendered[focusTree], right)
}

func (a app) paneContent(owner focus, area rect) string {
	switch owner {
	case focusTree:
		return a.tree.view(area.w, area.h, a.focus == focusTree)
	case focusRequest:
		return a.request.view(area.w, area.h)
	}
	return a.response.view(area.w, area.h)
}

func (a app) pane(content string, area rect, owner focus) string {
	style := frame
	if a.focus == owner {
		style = focused
	}
	return style.Width(max(1, area.w-borderSize)).Height(max(1, area.h-borderSize)).MaxWidth(area.w).MaxHeight(area.h).Render(content)
}

func (a app) header() string {
	collections, git := collectionsLabel, gitLabel
	if a.tab == tabCollections {
		collections = activeTab.Render(collections)
	} else {
		git = activeTab.Render(git)
	}
	environment := ""
	if name := a.environmentName(); name != "" {
		environment = "  env: " + clean(name)
	}
	line := accent.Render(brandLabel) + " " + collections + git + dim.Render(environment+"  "+a.git.summary())
	return fit(line, a.width)
}

func (a app) footer() string {
	hint := a.hint()
	if a.status != "" {
		hint = warn.Render(flat(a.status)) + dim.Render("  ·  ") + hint
	}
	return fit(hint, a.width)
}

func (a app) hint() string {
	switch {
	case a.overlay != nil:
		return hintBar(a.overlay.keys())
	case a.tab == tabGit:
		return hintBar(a.git.keys() + "  ctrl+p palette  F1 collections  T theme  ? help  q quit")
	case a.focus == focusRequest:
		return hintBar(a.request.keys() + "  enter send  tab pane  ? help")
	case a.focus == focusResponse && a.response.capturing():
		return hintBar(a.response.keys())
	case a.focus == focusResponse:
		return hintBar(a.response.keys() + "  ctrl+p palette  tab pane  ? help")
	}
	return hintBar("j/k move  enter send  / filter  ctrl+p palette  y curl  R run  H history  V vars  e edit  E env  T theme  ? help  q quit")
}

func (a app) helpLines() []string {
	rows := []string{
		bold.Render("Keys"),
		"",
		"  tab / shift+tab   move between tree, request and response",
		"  1 2 or F1 F2      Collections and Git tabs (1 2 do not work in the response pane)",
		"  enter             send the selected request",
		"  esc               cancel a request that is being sent, or clear a response search or filter",
		"  e                 edit the selected request (Gostman workspaces only)",
		"  y                 copy the selected request as a curl command (tree and request panes)",
		"  ctrl+e            while editing headers or body: open the field in $EDITOR, then $VISUAL, else notepad or vi",
		"  E                 next environment",
		"  R                 run the folder of the selected request (tree pane), esc cancels the run",
		"  H                 history of this session's sends, enter reopens a response",
		"  V                 variables of this environment, secrets are masked, r reveals them",
		"  /                 filter the request tree: type, enter keeps it, esc clears it",
		"  ctrl+p            command palette: requests, environments and actions",
		"  T                 next theme (start with --theme or GOSTMAN_THEME; NO_COLOR starts mono)",
		"  mouse             wheel scrolls the pane under the pointer, click focuses a pane, selects a row or opens a tab",
		"                    shift+drag selects text while the mouse is on",
		"  / n N             search the response tab, jump to the next or previous match",
		"  f                 filter the JSON body with a path: .items[0].name  .items[].id  .[\"a.b\"]  .data.users[-1]",
		"  c s               copy the response body, save it to a file in the current directory",
		"  ?                 this help, j/k scroll, any other key closes it",
		"  q or ctrl+c       quit",
	}
	if len(a.stored.Warnings) > 0 {
		rows = append(rows, "", bold.Render("Import warnings"))
		for _, warning := range a.stored.Warnings {
			rows = append(rows, "  "+flat(warning))
		}
	}
	if a.config.Notice != "" {
		rows = append(rows, "", bold.Render("Command line"), "  "+flat(a.config.Notice))
	}
	return rows
}
