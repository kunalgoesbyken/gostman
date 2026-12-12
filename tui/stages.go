package tui

import "strings"

type stageResult struct {
	rows  []string
	label string
}

type rowStage interface {
	apply(rows []string) stageResult
}

func (r stageResult) through(stages ...rowStage) stageResult {
	labels := []string{r.label}
	for _, stage := range stages {
		out := stage.apply(r.rows)
		r.rows = out.rows
		labels = append(labels, out.label)
	}
	r.label = joinLabels(labels...)
	return r
}

func joinLabels(labels ...string) string {
	var kept []string
	for _, label := range labels {
		if label != "" {
			kept = append(kept, label)
		}
	}
	return strings.Join(kept, "  ")
}

type wrapStage struct{ width int }

func (w wrapStage) apply(rows []string) stageResult {
	return stageResult{rows: wrapRows(rows, w.width)}
}

type memo[K comparable, V any] struct {
	key    K
	value  V
	filled bool
}

func (m *memo[K, V]) get(key K, build func() V) V {
	if !m.filled || m.key != key {
		m.key, m.value, m.filled = key, build(), true
	}
	return m.value
}

type layoutKey struct {
	tab, width int
	filter     string
}

type pageKey struct {
	layout  layoutKey
	query   string
	current int
}

type pageMemos struct {
	layout memo[layoutKey, stageResult]
	page   memo[pageKey, stageResult]
}
