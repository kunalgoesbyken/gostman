package tui

import (
	"context"
	"fmt"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/runner"
)

const (
	curlHTTPOnly    = "copy as curl works for HTTP requests only"
	noRequestToCopy = "select a request first"
	curlLabelStart  = "curl for "
	osc52Notice     = "sent %s to the terminal clipboard (OSC 52)"
)

type noticeMsg string

func (a app) copyCurl() (tea.Model, tea.Cmd) {
	listed, ok := a.tree.selected()
	switch {
	case !ok:
		a.status = noRequestToCopy
		return a, nil
	case protocolKind(listed.Request) != "":
		a.status = curlHTTPOnly
		return a, nil
	}
	return a, curlCommand(a.session, listed.Request)
}

func curlCommand(session *runner.Session, request runner.Request) tea.Cmd {
	return func() tea.Msg {
		outgoing, err := session.Outgoing(context.Background(), request)
		if err != nil {
			return noticeMsg(err.Error())
		}
		text, err := outgoing.Curl()
		if err != nil {
			return noticeMsg(err.Error())
		}
		return copyText(text, curlLabelStart+clean(request.Name))()
	}
}

func (a app) finishCopy(msg copiedMsg) app {
	a.status = "copied " + msg.label
	if msg.err != nil {
		a.status = fmt.Sprintf(osc52Notice, msg.label)
	}
	return a
}

func (a app) finishNotice(msg noticeMsg) app {
	a.status = string(msg)
	return a
}

func (a app) finishEdit(msg editedMsg) (tea.Model, tea.Cmd) {
	next, cmd := a.broadcast(msg)
	updated := next.(app)
	if msg.err != nil {
		updated.status = "editor: " + msg.err.Error()
	}
	return updated, cmd
}
