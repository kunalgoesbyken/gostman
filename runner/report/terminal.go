package report

import "os"

const (
	NoColorVariable    = "NO_COLOR"
	ForceColorVariable = "FORCE_COLOR"
)

func SupportsColor(file *os.File) bool {
	accepted := acceptsEscapes(file)
	if os.Getenv(NoColorVariable) != "" {
		return false
	}
	switch os.Getenv(ForceColorVariable) {
	case "", "0", "false":
		return accepted
	default:
		return true
	}
}
