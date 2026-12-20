//go:build !windows && !darwin && !linux

package proxy

func read() (Settings, bool) {
	return Settings{}, false
}
