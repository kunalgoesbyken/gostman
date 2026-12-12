package tui

import (
	"slices"
	"strings"
	"unicode"
)

const (
	fieldSeparator  = '\x1f'
	scorePrefix     = 300
	scoreWordStart  = 200
	scoreContiguous = 100
	startPenaltyCap = 50
)

func fuzzyScore(query, text string) (int, []int, bool) {
	haystack := foldRunes(text)
	total := 0
	var positions []int
	for _, term := range strings.Fields(query) {
		score, found, ok := termScore(foldRunes(term), haystack)
		if !ok {
			return 0, nil, false
		}
		total += score
		positions = append(positions, found...)
	}
	slices.Sort(positions)
	return total, slices.Compact(positions), true
}

func foldRunes(text string) []rune {
	runes := []rune(text)
	for index, r := range runes {
		runes[index] = unicode.ToLower(r)
	}
	return runes
}

func termScore(term, haystack []rune) (int, []int, bool) {
	if score, positions, ok := contiguousScore(term, haystack); ok {
		return score, positions, true
	}
	return subsequenceScore(term, haystack)
}

func contiguousScore(term, haystack []rune) (int, []int, bool) {
	bestScore, bestStart, found := 0, 0, false
	fieldStart := 0
	for start := 0; start+len(term) <= len(haystack); start++ {
		if start > 0 && haystack[start-1] == fieldSeparator {
			fieldStart = start
		}
		if !slices.Equal(haystack[start:start+len(term)], term) {
			continue
		}
		if score := contiguousBonus(haystack, start, fieldStart); !found || score > bestScore {
			bestScore, bestStart, found = score, start, true
		}
	}
	return bestScore, span(bestStart, len(term)), found
}

func contiguousBonus(haystack []rune, start, fieldStart int) int {
	offset := start - fieldStart
	switch {
	case offset == 0:
		return scorePrefix
	case isWordBoundary(haystack[start-1]):
		return scoreWordStart - min(offset, startPenaltyCap)
	}
	return scoreContiguous - min(offset, startPenaltyCap)
}

func isWordBoundary(r rune) bool {
	return !unicode.IsLetter(r) && !unicode.IsDigit(r)
}

func subsequenceScore(term, haystack []rune) (int, []int, bool) {
	positions := make([]int, 0, len(term))
	for index, r := range haystack {
		if r == fieldSeparator {
			positions = positions[:0]
			continue
		}
		if r == term[len(positions)] {
			positions = append(positions, index)
		}
		if len(positions) == len(term) {
			gaps := positions[len(positions)-1] - positions[0] + 1 - len(term)
			return -gaps, positions, true
		}
	}
	return 0, nil, false
}

func span(start, length int) []int {
	positions := make([]int, length)
	for index := range positions {
		positions[index] = start + index
	}
	return positions
}

func positionSet(positions []int) map[int]bool {
	set := make(map[int]bool, len(positions))
	for _, position := range positions {
		set[position] = true
	}
	return set
}
