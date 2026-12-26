package report

import "os"

const (
	noColorVariable    = "NO_COLOR"
	forceColorVariable = "FORCE_COLOR"
)

func SupportsColor(file *os.File) bool {
	accepted := acceptsEscapes(file)
	if os.Getenv(noColorVariable) != "" {
		return false
	}
	switch os.Getenv(forceColorVariable) {
	case "", "0", "false":
		return accepted
	default:
		return true
	}
}
