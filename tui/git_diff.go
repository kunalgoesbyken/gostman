package tui

import (
	"fmt"
	"strings"

	"github.com/kunalgoesbyken/gostman/gitutil"
)

func gitDiffLines(diff gitutil.Diff) []string {
	if diff.Binary {
		return []string{"binary file, no text diff"}
	}
	if strings.TrimSpace(diff.Text) == "" && diff.Review != nil {
		return gitReviewLines(diff.Review)
	}
	if strings.TrimSpace(diff.Text) == "" {
		return []string{"no textual changes"}
	}
	return plainRows(diff.Text)
}

func gitReviewLines(review *gitutil.Review) []string {
	rows := []string{fmt.Sprintf("@@ %s %q %s", clean(review.Kind), clean(review.Name), clean(review.Status))}
	for _, field := range review.Fields {
		rows = append(rows, gitFieldLines(field)...)
	}
	return rows
}

func gitFieldLines(field gitutil.FieldNote) []string {
	rows := []string{" " + inline(field.Key)}
	if field.Before != "" {
		rows = append(rows, gitPrefixed("-", []string{field.Before})...)
	}
	if field.After != "" {
		rows = append(rows, gitPrefixed("+", []string{field.After})...)
	}
	rows = append(rows, gitPrefixed("-", field.Removed)...)
	rows = append(rows, gitPrefixed("+", field.Added)...)
	return append(rows, gitPrefixed("~", field.Changed)...)
}

func gitPrefixed(prefix string, values []string) []string {
	rows := make([]string, 0, len(values))
	for _, value := range values {
		rows = append(rows, prefix+" "+flat(clean(value)))
	}
	return rows
}
