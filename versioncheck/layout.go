package versioncheck

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

const (
	Repository       = "kunalgoesbyken/gostman"
	ReleasesPage     = "https://github.com/" + Repository + "/releases"
	LatestReleaseAPI = "https://api.github.com/repos/" + Repository + "/releases/latest"
	LatestDownload   = ReleasesPage + "/latest/download/"

	CliFolder  = "cli"
	WindowsApp = "Gostman.exe"
	WindowsCli = "gostman.exe"
	UnixApp    = "gostman-desktop"
	UnixCli    = "gostman"
)

func isFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Mode().IsRegular()
}

func Executable() string {
	exe, err := os.Executable()
	if err != nil {
		return ""
	}
	if resolved, err := filepath.EvalSymlinks(exe); err == nil {
		return resolved
	}
	return exe
}

func CliBeside(app string) string {
	if app == "" {
		return ""
	}
	dir := filepath.Dir(app)
	candidate := filepath.Join(dir, CliFolder, WindowsCli)
	if runtime.GOOS != "windows" {
		candidate = filepath.Join(dir, UnixCli)
		if filepath.Base(app) != UnixApp {
			return ""
		}
	}
	if isFile(candidate) {
		return candidate
	}
	return ""
}

func AppBeside(command string) string {
	if command == "" {
		return ""
	}
	dir := filepath.Dir(command)
	candidate := filepath.Join(dir, UnixApp)
	if runtime.GOOS == "windows" {
		if !strings.EqualFold(filepath.Base(dir), CliFolder) {
			return ""
		}
		candidate = filepath.Join(filepath.Dir(dir), WindowsApp)
	}
	if isFile(candidate) {
		return candidate
	}
	return ""
}
