//go:build !windows

package versioncheck

func appVersion(string) string {
	return ""
}
