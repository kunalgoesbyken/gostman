package versioncheck

import (
	"slices"
	"strconv"
	"strings"
)

func numbers(version string) []int {
	core, _, _ := strings.Cut(strings.TrimPrefix(strings.TrimSpace(version), "v"), "-")
	fields := strings.Split(core, ".")
	parsed := make([]int, len(fields))
	for i, field := range fields {
		number, err := strconv.Atoi(field)
		if err != nil || number < 0 {
			return nil
		}
		parsed[i] = number
	}
	return parsed
}

func padded(parsed []int, length int) []int {
	return append(parsed, make([]int, length-len(parsed))...)
}

const longestVersion = 32

func spelledAsVersion(version string) bool {
	if version == "" || len(version) > longestVersion {
		return false
	}
	for _, char := range version {
		plain := char >= '0' && char <= '9' || char >= 'a' && char <= 'z' || char >= 'A' && char <= 'Z'
		if !plain && !strings.ContainsRune(".-+", char) {
			return false
		}
	}
	return true
}

func Valid(version string) bool {
	return spelledAsVersion(version) && numbers(version) != nil
}

func Newer(candidate, current string) bool {
	next, now := numbers(candidate), numbers(current)
	if next == nil || now == nil {
		return false
	}
	length := max(len(next), len(now))
	return slices.Compare(padded(next, length), padded(now, length)) > 0
}

func Older(command, app string) bool {
	return Newer(app, command)
}
