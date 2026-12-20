package dynamic

import (
	"math/rand/v2"
	"strconv"
	"strings"
)

const (
	maxRandomIntSpan   = 1 << 31
	defaultRandomLimit = 1000
	hexDigits          = "0123456789abcdef"
	alphaNumerics      = "abcdefghijklmnopqrstuvwxyz0123456789"
)

func pick(options []string) string {
	return options[rand.IntN(len(options))]
}

func randomFrom(alphabet string, length int) string {
	out := make([]byte, length)
	for i := range out {
		out[i] = alphabet[rand.IntN(len(alphabet))]
	}
	return string(out)
}

func randomEmail() string {
	return strings.ToLower(pick(firstNames)) + "." + strings.ToLower(pick(lastNames)) + strconv.Itoa(rand.IntN(1000)) + "@" + pick(mailHosts)
}
