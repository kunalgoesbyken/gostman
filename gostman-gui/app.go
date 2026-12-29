package main

import (
	"context"

	"gostman-gui/internal/agents"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/archive"
	"gostman-gui/internal/assist"
	"gostman-gui/internal/collection"
	"gostman-gui/internal/core"
	"gostman-gui/internal/erase"
	"gostman-gui/internal/files"
	"gostman-gui/internal/git"
	"gostman-gui/internal/links"
	"gostman-gui/internal/live"
	"gostman-gui/internal/monitors"
	"gostman-gui/internal/network"
	"gostman-gui/internal/requests"
	"gostman-gui/internal/secretconn"
	"gostman-gui/internal/secretstore"
	"gostman-gui/internal/servers"
	"gostman-gui/internal/specs"
	"gostman-gui/internal/updates"
	"gostman-gui/internal/window"
)

type App struct {
	core    *core.Core
	coll    *collection.Collection
	net     *network.Network
	window  *window.Window
	updates *updates.Updates
	inbox   *links.Inbox
	bodies  *requests.Bodies
	servers *servers.Servers
	live    *live.Live
}

func (a *App) startup(ctx context.Context) {
	a.core.Attach(ctx)
	a.window.RestoreEarly()
	a.restoreState()
	a.coll.Start()
	go updates.RestoreOnStart(a.updates)
	a.inbox.ReceiveLaunchArguments()
}

func (a *App) restoreState() {
	defer a.core.MarkReady()
	appdata.MigrateSections()
	appdata.StartBackups(currentVersion)
	go a.coll.SweepForgottenSecrets()
	a.net.Load()
	a.coll.Restore()
}

func newApp(app *core.Core, vault *secretstore.Store) (*App, []interface{}) {
	coll := collection.New(app, vault)
	net := network.New(app, vault, coll)
	win := window.New(app)
	repository := git.New(app, coll)
	updated := updates.New(app, net, currentVersion, releaseKeyText)
	inbox := links.NewInbox(app, coll)
	bodies := requests.NewBodies()
	mock := servers.NewMock(app, net, coll)
	capture := servers.NewCapture(app, net, coll)
	loadTest := servers.NewLoadTest(app, net)
	sockets := live.NewSockets(app, net)
	grpcStream := live.NewGrpcStream(app, net)
	running := servers.New(mock, capture, loadTest)
	backups := appdata.NewBackups(currentVersion, net.Load)

	a := &App{
		core:    app,
		coll:    coll,
		net:     net,
		window:  win,
		updates: updated,
		inbox:   inbox,
		bodies:  bodies,
		servers: running,
		live:    live.New(sockets, grpcStream),
	}
	bound := []interface{}{
		&appdata.Sections{},
		backups,
		collection.NewData(coll),
		collection.NewWorkspaces(coll),
		collection.NewTrusted(coll),
		network.NewSettings(net),
		files.New(app),
		window.NewControls(win),
		repository,
		git.NewComments(repository),
		updated,
		mock,
		capture,
		loadTest,
		sockets,
		grpcStream,
		live.NewStreams(app, net),
		requests.NewRequests(app, net, bodies),
		requests.NewOAuth(app, net),
		requests.NewGrpc(app, net),
		requests.NewMcp(app, net, coll),
		specs.New(app, net, coll),
		assist.New(app, vault),
		monitors.New(app, net, vault),
		archive.New(),
		agents.New(coll),
		secretconn.New(app, coll, vault),
		links.NewLinks(inbox, net),
		erase.New(running, coll, vault, net),
	}
	return a, bound
}
