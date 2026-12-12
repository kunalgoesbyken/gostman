package tui

import (
	"maps"
	"slices"
	"strings"

	tea "github.com/charmbracelet/bubbletea"
)

const (
	secretMask  = "••••"
	noEnvName   = "no environment"
	nameColumn  = 28
	nameShare   = 2
	valueMargin = 2
)

var secretMarkers = []string{"token", "secret", "password", "key", "auth"}

func secretName(name string) bool {
	lower := strings.ToLower(name)
	return slices.ContainsFunc(secretMarkers, func(marker string) bool { return strings.Contains(lower, marker) })
}

type variableRow struct {
	name   string
	value  string
	secret bool
}

func (r variableRow) shown(revealed bool) string {
	if r.secret && !revealed {
		return dim.Render(secretMask)
	}
	return flat(r.value)
}

func variableRows(values, referenced map[string]string) []variableRow {
	merged := maps.Clone(values)
	if merged == nil {
		merged = map[string]string{}
	}
	maps.Copy(merged, referenced)
	rows := make([]variableRow, 0, len(merged))
	for _, name := range slices.Sorted(maps.Keys(merged)) {
		_, fromReference := referenced[name]
		rows = append(rows, variableRow{name: name, value: merged[name], secret: fromReference || secretName(name)})
	}
	return rows
}

type variablesOverlay struct {
	environment string
	rows        []variableRow
	revealed    bool
	list        picker
	shut        bool
}

func newVariablesOverlay(environment string, values, referenced map[string]string) variablesOverlay {
	if environment == "" {
		environment = noEnvName
	}
	return variablesOverlay{environment: environment, rows: variableRows(values, referenced)}
}

func (o variablesOverlay) update(msg tea.KeyMsg) (overlay, appStep) {
	name := msg.String()
	switch name {
	case "esc":
		o.shut = true
	case "r":
		o.revealed = !o.revealed
	default:
		o.list = o.list.key(name, len(o.rows))
	}
	return o, nil
}

func (o variablesOverlay) nameWidth(width int) int {
	widest := 0
	for _, row := range o.rows {
		widest = max(widest, len([]rune(clean(row.name))))
	}
	return min(widest, nameColumn, max(1, width/nameShare))
}

func (o variablesOverlay) lines(width int) []string {
	column := o.nameWidth(width)
	lines := make([]string, len(o.rows))
	for index, row := range o.rows {
		line := pad(clean(row.name), column) + strings.Repeat(" ", valueMargin) + row.shown(o.revealed)
		lines[index] = selectRow(line, width, index == o.list.cursor)
	}
	return lines
}

func (o variablesOverlay) view(width, height int) string {
	inner, rows := panelArea(width, height)
	title := bold.Render("Variables") + dim.Render("  env: "+clean(o.environment))
	if len(o.rows) == 0 {
		return panelBlock([]string{title, "", dim.Render("no variables")}, inner, rows)
	}
	lines := o.lines(inner)
	visible := max(1, rows-2)
	return panelBlock(append([]string{title, ""}, window(lines, scrollOffset(o.list.cursor, visible, len(lines)), visible)...), inner, rows)
}

func (o variablesOverlay) keys() string {
	if o.revealed {
		return "j/k move  r hide secrets  esc close"
	}
	return "j/k move  r reveal secrets  esc close"
}

func (o variablesOverlay) closed() bool { return o.shut }
