package report

import "os"

const (
	noColorVariable    = "NO_COLOR"
	forceColorVariable = "FORCE_COLOR"
)

func SupportsColor(file *os.File) bool {
	if os.Getenv(noColorVariable) != "" {
		return false
	}
	switch os.Getenv(forceColorVariable) {
	case "", "0", "false":
	default:
		return true
	}
	return acceptsEscapes(file)
}
