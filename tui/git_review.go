package tui

import (
	"fmt"

	"github.com/kunalgoesbyken/gostman/gitutil"
)

func gitReviewLines(review *gitutil.Review) []string {
	rows := []string{fmt.Sprintf("@@ %s %q %s", clean(review.Kind), clean(review.Name), clean(review.Status))}
	for _, field := range review.Fields {
		rows = append(rows, gitFieldLines(field)...)
	}
	return rows
}

func gitFieldLines(field gitutil.FieldNote) []string {
	rows := []string{" " + gitInline(field.Key)}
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
		rows = append(rows, prefix+" "+gitFlat(clean(value)))
	}
	return rows
}
