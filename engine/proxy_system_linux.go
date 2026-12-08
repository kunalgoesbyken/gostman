//go:build linux

package engine

import (
	"context"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

const (
	desktopCommandTimeout = 3 * time.Second
	desktopReadLimit      = 64 << 10
	gsettingsCommand      = "gsettings"
)

func readOSSettings() (osSettings, bool) {
	readers := []func() (osSettings, bool){readGnome, readKDE}
	if kdeNamed(os.Getenv("XDG_CURRENT_DESKTOP")) {
		readers[0], readers[1] = readers[1], readers[0]
	}
	for _, read := range readers {
		if settings, found := read(); found {
			settings.overridesEnvironment = true
			return settings, true
		}
	}
	return osSettings{}, false
}

func readGnome() (osSettings, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), desktopCommandTimeout)
	defer cancel()
	command := exec.CommandContext(ctx, gsettingsCommand, "list-recursively", gnomeSchema)
	pipe, err := command.StdoutPipe()
	if err != nil || command.Start() != nil {
		return osSettings{}, false
	}
	output, _ := io.ReadAll(io.LimitReader(pipe, desktopReadLimit))
	command.Wait()
	return parseGnome(string(output))
}

func readKDE() (osSettings, bool) {
	for _, path := range kdeConfigPaths() {
		if content, err := readLimited(path); err == nil {
			if settings, found := parseKDE(content); found {
				return settings, true
			}
		}
	}
	return osSettings{}, false
}

func kdeConfigPaths() []string {
	home, err := os.UserHomeDir()
	if err != nil {
		return nil
	}
	config := os.Getenv("XDG_CONFIG_HOME")
	if config == "" {
		config = filepath.Join(home, ".config")
	}
	return []string{
		filepath.Join(config, "kioslaverc"),
		filepath.Join(home, ".kde", "share", "config", "kioslaverc"),
		filepath.Join(home, ".kde4", "share", "config", "kioslaverc"),
	}
}

func readLimited(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()
	content, err := io.ReadAll(io.LimitReader(file, desktopReadLimit))
	return string(content), err
}
