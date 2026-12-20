//go:build darwin

package proxy

import (
	"context"
	"os/exec"
)

const scutilCommand = "/usr/sbin/scutil"

func read() (Settings, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), commandTimeout)
	defer cancel()
	output, err := exec.CommandContext(ctx, scutilCommand, "--proxy").Output()
	if err != nil {
		return Settings{}, false
	}
	return parseScutil(string(output))
}
