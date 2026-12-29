package updates

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/childproc"
	"github.com/kunalgoesbyken/gostman/versioncheck"
)

const (
	commandLineTimeout = 3 * time.Second
	commandLineGrace   = time.Second
	maxVersionOutput   = 64
	versionArgument    = "version"
	outputTooLong      = "the command line wrote more than a version number"
)

type CommandLine struct {
	Found   bool   `json:"found"`
	Version string `json:"version,omitempty"`
	Older   bool   `json:"older"`
}

type cappedOutput struct {
	text   bytes.Buffer
	cancel context.CancelFunc
	over   bool
}

func (c *cappedOutput) Write(chunk []byte) (int, error) {
	room := maxVersionOutput - c.text.Len()
	if len(chunk) <= room {
		return c.text.Write(chunk)
	}
	c.over = true
	c.cancel()
	return 0, errors.New(outputTooLong)
}

type askedVersion struct {
	path     string
	size     int64
	modified time.Time
	version  string
}

var (
	askedMu sync.Mutex
	asked   askedVersion
)

func queryVersion(path string) string {
	ctx, cancel := context.WithTimeout(context.Background(), commandLineTimeout)
	defer cancel()
	command := exec.CommandContext(ctx, path, versionArgument)
	childproc.NoWindow(command)
	command.WaitDelay = commandLineGrace
	output := &cappedOutput{cancel: cancel}
	command.Stdout = output
	if command.Run() != nil || output.over {
		return ""
	}
	version := strings.TrimSpace(output.text.String())
	if !versioncheck.Valid(version) {
		return ""
	}
	return version
}

func commandLineVersion(path string) string {
	info, err := os.Stat(path)
	if err != nil {
		return ""
	}
	askedMu.Lock()
	defer askedMu.Unlock()
	if asked.path == path && asked.size == info.Size() && asked.modified.Equal(info.ModTime()) {
		return asked.version
	}
	version := queryVersion(path)
	if version == "" {
		return ""
	}
	asked = askedVersion{path: path, size: info.Size(), modified: info.ModTime(), version: version}
	return version
}

func (s *Updates) CommandLine() CommandLine {
	path := versioncheck.CliBeside(versioncheck.Executable())
	if path == "" {
		return CommandLine{}
	}
	version := commandLineVersion(path)
	return CommandLine{Found: true, Version: version, Older: versioncheck.Older(version, s.version)}
}
