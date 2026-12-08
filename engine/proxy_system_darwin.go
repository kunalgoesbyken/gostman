//go:build darwin

package engine

import "os/exec"

func readOSSettings() (osSettings, bool) {
	output, err := exec.Command("/usr/sbin/scutil", "--proxy").Output()
	if err != nil {
		return osSettings{}, false
	}
	return parseScutil(string(output))
}
