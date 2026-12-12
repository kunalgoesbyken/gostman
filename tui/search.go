package tui

import (
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/charmbracelet/lipgloss"
	"github.com/charmbracelet/x/ansi"
)

const maxSearchMatches = 10000

type match struct{ row, from, to int }

type searchHits struct {
	list   []match
	capped bool
}

type searchStage struct {
	query   string
	current int
}

func (s searchStage) find(rows []string) searchHits {
	if s.query == "" {
		return searchHits{}
	}
	runes := utf8.RuneCountInString(s.query)
	var hits searchHits
	for row, text := range rows {
		for _, span := range foldSpans(ansi.Strip(text), s.query, runes) {
			if len(hits.list) == maxSearchMatches {
				hits.capped = true
				return hits
			}
			hits.list = append(hits.list, match{row: row, from: span[0], to: span[1]})
		}
	}
	return hits
}

func (s searchStage) apply(rows []string) stageResult {
	hits := s.find(rows)
	current := max(0, min(s.current, len(hits.list)-1))
	shown := slices.Clone(rows)
	for start := 0; start < len(hits.list); {
		end := start
		for end < len(hits.list) && hits.list[end].row == hits.list[start].row {
			end++
		}
		row := hits.list[start].row
		shown[row] = highlightRow(rows[row], hits.list[start:end], current-start)
		start = end
	}
	return stageResult{rows: shown, label: hits.label(current)}
}

func (h searchHits) label(current int) string {
	if len(h.list) == 0 {
		return warn.Render("no matches")
	}
	total := fmt.Sprint(len(h.list))
	if h.capped {
		total += "+"
	}
	return accent.Render(fmt.Sprintf("match %d/%s", current+1, total))
}

func (h searchHits) firstFrom(row int) int {
	index := slices.IndexFunc(h.list, func(m match) bool { return m.row >= row })
	return max(0, index)
}

func foldSpans(text, query string, runes int) [][2]int {
	var spans [][2]int
	for start := 0; start < len(text); {
		end := runesEnd(text, start, runes)
		if end < 0 {
			break
		}
		if strings.EqualFold(text[start:end], query) {
			spans = append(spans, [2]int{start, end})
			start = end
			continue
		}
		_, size := utf8.DecodeRuneInString(text[start:])
		start += size
	}
	return spans
}

func runesEnd(text string, start, runes int) int {
	end := start
	for range runes {
		if end >= len(text) {
			return -1
		}
		_, size := utf8.DecodeRuneInString(text[end:])
		end += size
	}
	return end
}

func highlightRow(row string, matches []match, active int) string {
	plain := ansi.Strip(row)
	var out strings.Builder
	cursor := 0
	for i, m := range matches {
		left := ansi.StringWidth(plain[:m.from])
		right := left + ansi.StringWidth(plain[m.from:m.to])
		out.WriteString(ansi.Cut(row, cursor, left))
		out.WriteString(hitStyle(i == active).Render(ansi.Strip(ansi.Cut(row, left, right))))
		cursor = right
	}
	out.WriteString(ansi.Cut(row, cursor, ansi.StringWidth(plain)))
	return out.String()
}

func hitStyle(active bool) lipgloss.Style {
	if active {
		return activeTab
	}
	return lipgloss.NewStyle().Reverse(true)
}

func (p responsePane) hits() searchHits {
	return p.search.find(p.layout(p.tab, p.size.width).rows)
}

func (p responsePane) retarget() responsePane {
	hits := p.hits()
	p.search.current = hits.firstFrom(p.offsets[p.tab])
	return p.reveal(hits)
}

func (p responsePane) stepSearch(step int) responsePane {
	hits := p.hits()
	if len(hits.list) == 0 {
		return p
	}
	p.search.current = (p.search.current + step + len(hits.list)) % len(hits.list)
	return p.reveal(hits)
}

func (p responsePane) reveal(hits searchHits) responsePane {
	if len(hits.list) == 0 {
		return p
	}
	row := hits.list[p.search.current].row
	page := p.bodyHeight(p.size.height)
	if row < p.offsets[p.tab] || row >= p.offsets[p.tab]+page {
		p.offsets[p.tab] = max(0, row-page/2)
	}
	return p
}
