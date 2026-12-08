package main

import (
	"context"
	"embed"
	"log"
	"net/http"
	"os"
	"runtime"
	"strings"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/menu"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/mac"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed all:frontend/dist
var assets embed.FS

const (
	sandboxWorkerPrefix = "/assets/sandbox.worker."
	sandboxPolicy       = "default-src 'none'; script-src 'unsafe-eval'"
	singleInstanceID    = "app.gostman.desktop"
	maxWindowSide       = 16384
)

func isolateSandbox(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, sandboxWorkerPrefix) {
			w.Header().Set("Content-Security-Policy", sandboxPolicy)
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

func (a *App) showExistingWindow() {
	wailsruntime.WindowUnminimise(a.ctx)
	wailsruntime.Show(a.ctx)
}

func (a *App) closeDown(ctx context.Context) {
	a.cancelLiveStreams()
	a.stopServers(ctx)
	a.installOnQuit()
}

func main() {
	if purgeRequested(os.Args[1:]) {
		os.Exit(runPurge())
	}
	frameless := opensFrameless()
	app := NewApp(frameless)
	theme := savedWindowTheme()
	app.savedWindow, app.hasSavedWindow = loadWindowState()
	width, height, startState := startingWindow(app.savedWindow, app.hasSavedWindow)

	err := wails.Run(&options.App{
		Title:            "Gostman",
		Width:            width,
		Height:           height,
		WindowStartState: startState,
		MinWidth:         800,
		MinHeight:        600,
		MaxWidth:         maxWindowSide,
		MaxHeight:        maxWindowSide,
		Frameless:        frameless,
		AssetServer:      &assetserver.Options{Assets: assets, Middleware: isolateSandbox},
		BackgroundColour: &theme.background,
		OnStartup:        app.startup,
		OnDomReady:       app.restoreWindowOnceShown,
		OnBeforeClose:    app.rememberWindow,
		OnShutdown:       app.closeDown,
		Menu:             applicationMenu(),
		Windows:          windowsOptions(theme),
		Mac:              &mac.Options{OnUrlOpen: app.receiveLink, OnFileOpen: app.receiveFile},
		Bind:             []interface{}{app},
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId:               singleInstanceID,
			OnSecondInstanceLaunch: app.handleSecondInstance,
		},
	})
	if err != nil {
		log.Fatal(err)
	}
}
