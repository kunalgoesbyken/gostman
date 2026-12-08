//go:build !windows && !darwin

package engine

func readOSSettings() (osSettings, bool) {
	return osSettings{}, false
}
