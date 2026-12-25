package appdata

import (
	"os/exec"
	"path/filepath"
	"runtime"
)

func revealCommand(path string) *exec.Cmd {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("explorer", filepath.Clean(path))
	case "darwin":
		return exec.Command("open", path)
	}
	return exec.Command("xdg-open", path)
}

func RevealFolder(path string) error {
	command := revealCommand(path)
	if err := command.Start(); err != nil {
		return err
	}
	go command.Wait()
	return nil
}
