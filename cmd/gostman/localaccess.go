package main

import (
	"flag"
	"os"
	"path/filepath"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

type localAccess struct {
	files   bool
	sockets bool
}

func (l *localAccess) register(flags *flag.FlagSet) {
	flags.BoolVar(&l.files, "allow-files", false, "")
	flags.BoolVar(&l.sockets, "allow-sockets", false, "")
}

func folderOf(source string) string {
	root, err := filepath.Abs(source)
	if err != nil {
		root = source
	}
	if info, err := os.Stat(root); err == nil && !info.IsDir() {
		root = filepath.Dir(root)
	}
	return root
}

func (l localAccess) grant(access *runner.Access, source string) {
	if l.files {
		root := folderOf(source)
		access.Files = engine.FolderFiles(root)
		access.OpenFile = engine.FolderOpener(root)
	}
	access.RawSockets = l.sockets
}
