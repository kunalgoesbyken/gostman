//go:build darwin

package proxy

import "os/exec"

func read() (Settings, bool) {
	output, err := exec.Command("/usr/sbin/scutil", "--proxy").Output()
	if err != nil {
		return Settings{}, false
	}
	return parseScutil(string(output))
}
