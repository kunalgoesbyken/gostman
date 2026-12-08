//go:build !windows && !darwin && !linux

package engine

func readOSSettings() (osSettings, bool) {
	return osSettings{}, false
}
