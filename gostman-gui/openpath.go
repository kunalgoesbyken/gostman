package main

import (
	"errors"
	"io/fs"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"

	"github.com/kunalgoesbyken/gostman/deeplink"
	"github.com/kunalgoesbyken/gostman/importer"
	"github.com/kunalgoesbyken/gostman/workspace"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

const (
	openPathEventName = "openpath:received"
	maxOpenPaths      = 20
	maxOpenFileBytes  = 10 << 20
	localhostName     = "localhost"
	fileScheme        = "file"

	pathWorkspace = "workspace"
	pathImport    = "import"
	pathProblem   = "problem"

	reasonMissing     = "missing"
	reasonNoWorkspace = "noWorkspace"
	reasonUnreadable  = "unreadable"
	reasonTooMany     = "tooMany"
)

type OpenPath struct {
	Kind   string         `json:"kind"`
	Name   string         `json:"name,omitempty"`
	Root   string         `json:"root,omitempty"`
	File   string         `json:"file,omitempty"`
	Import *importer.File `json:"import,omitempty"`
	Reason string         `json:"reason,omitempty"`
	Detail string         `json:"detail,omitempty"`
	Count  int            `json:"count,omitempty"`
}

func problem(reason, name, detail string) OpenPath {
	return OpenPath{Kind: pathProblem, Reason: reason, Name: name, Detail: detail}
}

func isLinkArgument(argument string) bool {
	return len(argument) > len(deeplink.Scheme) && strings.EqualFold(argument[:len(deeplink.Scheme)+1], deeplink.Scheme+":")
}

func pathFromFileURL(raw string) (string, bool) {
	parsed, err := url.Parse(raw)
	if err != nil || !strings.EqualFold(parsed.Scheme, fileScheme) {
		return "", false
	}
	path := parsed.Path
	if parsed.Host != "" && !strings.EqualFold(parsed.Host, localhostName) {
		if runtime.GOOS != "windows" {
			return "", false
		}
		return filepath.FromSlash("//" + parsed.Host + path), true
	}
	if runtime.GOOS == "windows" && len(path) >= 3 && path[0] == '/' && path[2] == ':' {
		path = path[1:]
	}
	return filepath.FromSlash(path), true
}

func isBareDrive(path string) bool {
	return runtime.GOOS == "windows" && len(path) == 2 && path[1] == ':'
}

func absolutePath(argument, directory string) string {
	path := strings.Trim(argument, `"`)
	if fromURL, isURL := pathFromFileURL(path); isURL {
		path = fromURL
	}
	if isBareDrive(path) {
		path += `\`
	}
	if !filepath.IsAbs(path) && directory != "" {
		path = filepath.Join(directory, path)
	}
	if absolute, err := filepath.Abs(path); err == nil {
		return absolute
	}
	return filepath.Clean(path)
}

func pathArguments(args []string, directory string) []string {
	var paths []string
	for _, argument := range args {
		if argument == "" || strings.HasPrefix(argument, "-") || isLinkArgument(argument) {
			continue
		}
		path := absolutePath(argument, directory)
		if !slices.Contains(paths, path) {
			paths = append(paths, path)
		}
	}
	return paths
}

func baseName(path string) string {
	if name := filepath.Base(path); !strings.ContainsAny(name, `\/`) && name != "." {
		return name
	}
	return path
}

func knownRoot(root string) string {
	state, err := readWorkspaceState()
	target, statErr := os.Stat(root)
	if err != nil || statErr != nil {
		return root
	}
	for _, known := range state.Recent {
		if known == root {
			return root
		}
		if candidate, err := os.Stat(known); err == nil && os.SameFile(target, candidate) {
			return known
		}
	}
	return root
}

func isExistingWorkspace(path string) bool {
	state, err := workspace.Inspect(path)
	return err == nil && state == workspace.Existing
}

func workspaceAroundFolder(folder string) (string, bool) {
	if isExistingWorkspace(folder) {
		return folder, true
	}
	if nested := filepath.Join(folder, nestedWorkspace); isExistingWorkspace(nested) {
		return nested, true
	}
	return workspace.FindRoot(filepath.Dir(folder))
}

func isWorkspaceOwnFile(name string) bool {
	return strings.EqualFold(name, workspace.ManifestName) || strings.EqualFold(name, workspace.FolderFileName)
}

func detailOf(err error) string {
	if inner := errors.Unwrap(err); inner != nil {
		return inner.Error()
	}
	return err.Error()
}

func describeFolder(path string) OpenPath {
	root, found := workspaceAroundFolder(path)
	if !found {
		return problem(reasonNoWorkspace, baseName(path), "")
	}
	return OpenPath{Kind: pathWorkspace, Name: baseName(root), Root: knownRoot(root)}
}

func describeFile(path string, info fs.FileInfo) OpenPath {
	name := baseName(path)
	if root, found := workspace.FindRoot(filepath.Dir(path)); found {
		opened := OpenPath{Kind: pathWorkspace, Name: baseName(root), Root: knownRoot(root)}
		if relative, err := filepath.Rel(root, path); err == nil && !isWorkspaceOwnFile(name) {
			opened.File = filepath.Join(opened.Root, relative)
		}
		return opened
	}
	if !info.Mode().IsRegular() {
		return problem(reasonUnreadable, name, "not a regular file")
	}
	files, err := importer.ReadPath(path, maxOpenFileBytes)
	if err != nil {
		return problem(reasonUnreadable, name, detailOf(err))
	}
	return OpenPath{Kind: pathImport, Name: name, Import: &files[0]}
}

func describePath(path string) OpenPath {
	info, err := os.Stat(path)
	switch {
	case errors.Is(err, fs.ErrNotExist):
		return problem(reasonMissing, baseName(path), "")
	case err != nil:
		return problem(reasonUnreadable, baseName(path), detailOf(err))
	case info.IsDir():
		return describeFolder(path)
	}
	return describeFile(path, info)
}

func describePaths(args []string, directory string) []OpenPath {
	paths := pathArguments(args, directory)
	var described []OpenPath
	for _, path := range paths[:min(len(paths), maxOpenPaths)] {
		described = append(described, describePath(path))
	}
	if skipped := len(paths) - maxOpenPaths; skipped > 0 {
		described = append(described, OpenPath{Kind: pathProblem, Reason: reasonTooMany, Count: skipped})
	}
	return described
}

func (a *App) receivePaths(args []string, directory string) {
	described := describePaths(args, directory)
	if len(described) == 0 {
		return
	}
	a.paths.add(described...)
	if a.ctx != nil {
		wailsruntime.EventsEmit(a.ctx, openPathEventName)
	}
}

func (a *App) receiveFile(path string) {
	go a.receivePaths([]string{path}, "")
}

func (a *App) TakeOpenPaths() []OpenPath {
	return a.paths.take()
}

func (a *App) RequestIdAt(path string) string {
	folder := openFolder()
	if folder == nil {
		return ""
	}
	id, _ := folder.RequestIdAt(absolutePath(path, ""))
	return id
}
