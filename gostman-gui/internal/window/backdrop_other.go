//go:build !windows

package window

func supportsSystemBackdrop() bool {
	return false
}
