package tui

import (
	"context"
	"fmt"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/runner"
)

type enterKind int

const (
	enterSwitch enterKind = iota
	enterReload
)

const (
	switchingNotice = "resolving secrets for the new environment, press esc to cancel"
	cancelledSwitch = "environment switch cancelled"
	busyNotice      = "wait for the request to finish, or press esc to cancel it"
)

type entering struct {
	seq    int
	kind   enterKind
	target int
	cancel context.CancelFunc
}

type enteredMsg struct {
	seq    int
	kind   enterKind
	index  int
	stored runner.Collection
	same   bool
	entry  runner.Entry
	err    error
}

func (a app) switching() bool { return a.entering != nil && a.entering.kind == enterSwitch }

func (a app) running() bool {
	run, ok := a.overlay.(runOverlay)
	return ok && !run.drained
}

func (a app) busy() bool { return a.cancelSend != nil || a.running() }

func (a app) beginEntering(kind enterKind, target int) (app, context.Context) {
	if a.entering != nil {
		a.entering.cancel()
		a.reloadQueued = a.reloadQueued || (a.entering.kind == enterReload && kind == enterSwitch)
	}
	ctx, cancel := context.WithCancel(context.Background())
	a.enterSeq++
	a.entering = &entering{seq: a.enterSeq, kind: kind, target: target, cancel: cancel}
	return a, ctx
}

func (a app) startSwitch(index int) (app, tea.Cmd) {
	if a.busy() {
		a.status = busyNotice
		return a, nil
	}
	a, ctx := a.beginEntering(enterSwitch, index)
	a.status = switchingNotice
	return a, switchCmd(ctx, a.enterSeq, a.session, a.stored, a.environments[index], index, a.config.Variables)
}

func switchCmd(ctx context.Context, seq int, session *runner.Session, stored runner.Collection, name string, index int, variables map[string]string) tea.Cmd {
	return func() tea.Msg {
		entry, err := session.PrepareEntry(ctx, stored, "", name, variables)
		return enteredMsg{seq: seq, kind: enterSwitch, index: index, stored: stored, entry: entry, err: err}
	}
}

func (a app) startReload() (app, tea.Cmd) {
	if a.entering != nil {
		a.reloadQueued = true
		return a, nil
	}
	a, ctx := a.beginEntering(enterReload, a.environment)
	return a, reloadCmd(ctx, a.enterSeq, a.config.Source, a.session, a.stored, a.environment, a.config.Variables)
}

func reloadCmd(ctx context.Context, seq int, path string, session *runner.Session, previous runner.Collection, index int, variables map[string]string) tea.Cmd {
	return func() tea.Msg {
		stored, err := loader.Load(path)
		if err != nil {
			return enteredMsg{seq: seq, kind: enterReload, err: err}
		}
		names := environmentNames(stored)
		index = max(0, min(index, len(names)-1))
		msg := enteredMsg{seq: seq, kind: enterReload, index: index, stored: stored, same: stored.SameScopes(previous)}
		if !msg.same {
			name := ""
			if len(names) > 0 {
				name = names[index]
			}
			msg.entry, msg.err = session.PrepareEntry(ctx, stored, "", name, variables)
		}
		return msg
	}
}

func (a app) cancelEntering() (tea.Model, tea.Cmd) {
	if a.entering == nil {
		return a, nil
	}
	a.entering.cancel()
	if a.switching() {
		a.status = cancelledSwitch
	}
	a.entering = nil
	return a.afterBusy(nil)
}

func (a app) finishEntered(msg enteredMsg) (tea.Model, tea.Cmd) {
	if a.entering == nil || msg.seq != a.entering.seq {
		return a, nil
	}
	a.entering.cancel()
	a.entering = nil
	switch {
	case msg.err != nil && msg.kind == enterSwitch:
		a.status = msg.err.Error()
	case msg.err != nil:
		a.status = "could not reload: " + msg.err.Error()
		if !a.reloadQueued {
			a.selectAfter = ""
		}
	case msg.kind == enterSwitch:
		a = a.appliedSwitch(msg)
	case !msg.same && a.busy():
		a.reloadQueued = true
	default:
		a = a.appliedReload(msg)
	}
	return a.afterBusy(nil)
}

func (a app) appliedSwitch(msg enteredMsg) app {
	if err := a.session.Apply(msg.entry); err != nil {
		a.status = err.Error()
		return a
	}
	a.environment = msg.index
	a.response = a.response.inEnvironment(a.environmentName())
	a.session.Remember(a.givenAnswers())
	a.status = "environment: " + a.environmentName()
	return a
}

func (a app) appliedReload(msg enteredMsg) app {
	if !msg.same {
		if err := a.session.Apply(msg.entry); err != nil {
			a.status = err.Error()
			return a
		}
		a.session.Remember(a.givenAnswers())
	}
	listed, err := a.session.Catalog(msg.stored, "")
	if err != nil {
		a.status = err.Error()
		return a
	}
	a.stored = msg.stored
	a.environments = environmentNames(a.stored)
	a.environment = msg.index
	a.response = a.response.inEnvironment(a.environmentName())
	a.tree = a.tree.withListed(listed, a.stored.Folders)
	if a.selectAfter != "" {
		a.tree = a.tree.selectRequest(a.selectAfter)
		a.selectAfter = ""
	}
	return a.showSelected()
}

func (a app) afterBusy(cmd tea.Cmd) (tea.Model, tea.Cmd) {
	if !a.reloadQueued || a.busy() || a.entering != nil {
		return a, cmd
	}
	a.reloadQueued = false
	next, reload := a.startReload()
	return next, tea.Batch(cmd, reload)
}

func (a app) environmentLabel() string {
	name := a.environmentName()
	if !a.switching() {
		return name
	}
	return fmt.Sprintf("%s → %s (resolving secrets)", name, a.environments[a.entering.target])
}
