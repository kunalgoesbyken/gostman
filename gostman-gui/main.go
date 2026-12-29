package main

import (
	"context"
	"embed"
	"log"
	"net/http"
	"os"
	"runtime"
	"strings"

	"github.com/kunalgoesbyken/gostman/siteheaders"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/menu"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/appdata"
	"gostman-gui/internal/core"
	"gostman-gui/internal/erase"
	"gostman-gui/internal/secretstore"
	"gostman-gui/internal/updates"
	"gostman-gui/internal/window"
)

//go:embed all:frontend/dist
var assets embed.FS

const (
	singleInstanceID = "app.gostman.desktop"
)

func isolateSandbox(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, siteheaders.SandboxWorkerPrefix) {
			w.Header().Set("Content-Security-Policy", siteheaders.SandboxPolicy)
		}
		next.ServeHTTP(w, r)
	})
}

func applicationMenu() *menu.Menu {
	if runtime.GOOS != "darwin" {
		return nil
	}
	return menu.NewMenuFromItems(menu.AppMenu(), menu.EditMenu(), menu.WindowMenu())
}

func (a *App) handleSecondInstance(data options.SecondInstanceData) {
	a.showExistingWindow()
	a.inbox.ReceiveArguments(data.Args, data.WorkingDirectory)
}

func (a *App) showExistingWindow() {
	wailsruntime.WindowUnminimise(a.core.Context())
	wailsruntime.Show(a.core.Context())
}

func (a *App) pageLoaded(ctx context.Context) {
	a.window.ClearUnsaved()
	a.live.CloseSockets()
	a.bodies.Clear()
	a.window.RestoreOnceShown(ctx)
}

func (a *App) closeDown(ctx context.Context) {
	a.live.CloseSockets()
	a.bodies.Clear()
	a.live.CancelStreams()
	a.servers.StopAll()
	updates.InstallOnQuit(a.updates)
}

func main() {
	appCore := core.New()
	vault := secretstore.New(appdata.Dir, appCore.Announce)
	if erase.PurgeRequested(os.Args[1:]) {
		os.Exit(erase.RunPurge(vault))
	}
	app, bound := newApp(appCore, vault)
	width, height, startState := app.window.StartingWindow()

	err := wails.Run(&options.App{
		Title:            "Gostman",
		Width:            width,
		Height:           height,
		WindowStartState: startState,
		MinWidth:         800,
		MinHeight:        600,
		MaxWidth:         window.MaxSide,
		MaxHeight:        window.MaxSide,
		Frameless:        app.window.Frameless(),
		AssetServer:      &assetserver.Options{Assets: assets, Middleware: assetserver.ChainMiddleware(isolateSandbox, app.bodies.Serving)},
		BackgroundColour: app.window.BackgroundColour(),
		OnStartup:        app.startup,
		OnDomReady:       app.pageLoaded,
		OnBeforeClose:    app.window.BeforeClose,
		OnShutdown:       app.closeDown,
		Menu:             applicationMenu(),
		Windows:          app.window.WindowsOptions(),
		Mac:              &mac.Options{OnUrlOpen: app.inbox.ReceiveLink, OnFileOpen: app.inbox.ReceiveFile},
		Bind:             bound,
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId:               singleInstanceID,
			OnSecondInstanceLaunch: app.handleSecondInstance,
		},
	})
	if err != nil {
		log.Fatal(err)
	}
}
