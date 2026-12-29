package tui

import (
	"fmt"
	"os"
	"slices"
	"strings"

	"github.com/charmbracelet/lipgloss"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner/report"
)

const (
	themeEnv         = "GOSTMAN_THEME"
	defaultThemeName = "gostman"
	monoThemeName    = "mono"
)

type look struct {
	fg, bg                          lipgloss.TerminalColor
	bold, faint, reverse, underline bool
}

type edge struct {
	shape lipgloss.Border
	color lipgloss.TerminalColor
}

type scheme struct {
	accent, dim, good, warn, bad                            look
	tab, cursorBusy, cursorIdle                             look
	border, focusBorder                                     edge
	jsonKey, jsonString, jsonNumber, jsonKeyword, jsonPunct look
	methods                                                 map[string]look
	methodOther                                             look
}

type colors struct {
	accent, dim, good, warn, bad, border string
	onAccent, cursorBg, cursorFg         string
	key, str, number, keyword, punct     string
	get, post, put, patch, del, quiet    string
}

type namedTheme struct {
	name   string
	scheme scheme
}

func ink(hex string) look { return look{fg: lipgloss.Color(hex)} }

func strong(hex string) look {
	l := ink(hex)
	l.bold = true
	return l
}

func fromColors(c colors) scheme {
	highlighted := look{fg: lipgloss.Color(c.onAccent), bg: lipgloss.Color(c.accent), bold: true}
	return scheme{
		accent:      strong(c.accent),
		dim:         ink(c.dim),
		good:        ink(c.good),
		warn:        ink(c.warn),
		bad:         ink(c.bad),
		tab:         highlighted,
		cursorBusy:  highlighted,
		cursorIdle:  look{fg: lipgloss.Color(c.cursorFg), bg: lipgloss.Color(c.cursorBg)},
		border:      edge{shape: lipgloss.RoundedBorder(), color: lipgloss.Color(c.border)},
		focusBorder: edge{shape: lipgloss.RoundedBorder(), color: lipgloss.Color(c.accent)},
		jsonKey:     ink(c.key),
		jsonString:  ink(c.str),
		jsonNumber:  ink(c.number),
		jsonKeyword: ink(c.keyword),
		jsonPunct:   ink(c.punct),
		methods: map[string]look{
			"GET": strong(c.get), "POST": strong(c.post), "PUT": strong(c.put), "PATCH": strong(c.patch),
			"DELETE": strong(c.del), "HEAD": strong(c.quiet), "OPTIONS": strong(c.quiet), engine.MethodQuery: strong(c.get),
		},
		methodOther: strong(c.cursorFg),
	}
}

var monoPalette = scheme{
	accent:      look{bold: true},
	dim:         look{faint: true},
	warn:        look{bold: true},
	bad:         look{bold: true, underline: true},
	tab:         look{bold: true, reverse: true},
	cursorBusy:  look{bold: true, reverse: true},
	cursorIdle:  look{underline: true},
	border:      edge{shape: lipgloss.RoundedBorder()},
	focusBorder: edge{shape: lipgloss.ThickBorder()},
	jsonKey:     look{bold: true},
	jsonKeyword: look{underline: true},
	jsonPunct:   look{faint: true},
	methodOther: look{bold: true},
}

var themes = []namedTheme{
	{defaultThemeName, fromColors(colors{
		accent: "#00afff", dim: "#808080", good: "#00d787", warn: "#ffaf00", bad: "#ff5f5f", border: "#585858",
		onAccent: "#000000", cursorBg: "#444444", cursorFg: "#d0d0d0",
		key: "#87d7ff", str: "#87d787", number: "#ffaf5f", keyword: "#af87ff", punct: "#808080",
		get: "#00d787", post: "#ffaf00", put: "#00afff", patch: "#af87ff", del: "#ff5f5f", quiet: "#808080",
	})},
	{"catppuccin-mocha", fromColors(colors{
		accent: "#89b4fa", dim: "#7f849c", good: "#a6e3a1", warn: "#fab387", bad: "#f38ba8", border: "#45475a",
		onAccent: "#1e1e2e", cursorBg: "#45475a", cursorFg: "#cdd6f4",
		key: "#89dceb", str: "#a6e3a1", number: "#fab387", keyword: "#cba6f7", punct: "#7f849c",
		get: "#a6e3a1", post: "#f9e2af", put: "#89b4fa", patch: "#cba6f7", del: "#f38ba8", quiet: "#7f849c",
	})},
	{"dracula", fromColors(colors{
		accent: "#bd93f9", dim: "#6272a4", good: "#50fa7b", warn: "#ffb86c", bad: "#ff5555", border: "#44475a",
		onAccent: "#282a36", cursorBg: "#44475a", cursorFg: "#f8f8f2",
		key: "#8be9fd", str: "#f1fa8c", number: "#bd93f9", keyword: "#ff79c6", punct: "#6272a4",
		get: "#50fa7b", post: "#ffb86c", put: "#8be9fd", patch: "#bd93f9", del: "#ff5555", quiet: "#6272a4",
	})},
	{"nord", fromColors(colors{
		accent: "#88c0d0", dim: "#616e88", good: "#a3be8c", warn: "#ebcb8b", bad: "#bf616a", border: "#4c566a",
		onAccent: "#2e3440", cursorBg: "#434c5e", cursorFg: "#d8dee9",
		key: "#8fbcbb", str: "#a3be8c", number: "#b48ead", keyword: "#81a1c1", punct: "#616e88",
		get: "#a3be8c", post: "#ebcb8b", put: "#88c0d0", patch: "#b48ead", del: "#bf616a", quiet: "#616e88",
	})},
	{"gruvbox-dark", fromColors(colors{
		accent: "#fabd2f", dim: "#928374", good: "#b8bb26", warn: "#fe8019", bad: "#fb4934", border: "#504945",
		onAccent: "#282828", cursorBg: "#504945", cursorFg: "#ebdbb2",
		key: "#83a598", str: "#b8bb26", number: "#d3869b", keyword: "#fe8019", punct: "#928374",
		get: "#b8bb26", post: "#fe8019", put: "#83a598", patch: "#d3869b", del: "#fb4934", quiet: "#928374",
	})},
	{"tokyo-night", fromColors(colors{
		accent: "#7aa2f7", dim: "#737aa2", good: "#9ece6a", warn: "#e0af68", bad: "#f7768e", border: "#3b4261",
		onAccent: "#1a1b26", cursorBg: "#292e42", cursorFg: "#c0caf5",
		key: "#7dcfff", str: "#9ece6a", number: "#ff9e64", keyword: "#bb9af7", punct: "#737aa2",
		get: "#9ece6a", post: "#ff9e64", put: "#7aa2f7", patch: "#bb9af7", del: "#f7768e", quiet: "#737aa2",
	})},
	{monoThemeName, monoPalette},
}

func themeNames() []string {
	names := make([]string, len(themes))
	for i, theme := range themes {
		names[i] = theme.name
	}
	return names
}

func themeIndex(name string) (int, error) {
	index := slices.IndexFunc(themes, func(theme namedTheme) bool { return theme.name == name })
	if index < 0 {
		return 0, fmt.Errorf("unknown theme %q, valid themes: %s", name, strings.Join(themeNames(), ", "))
	}
	return index, nil
}

func CheckTheme(name string) error {
	if name == "" {
		return nil
	}
	_, err := themeIndex(name)
	return err
}

func pickTheme(flagValue string) (int, error) {
	switch {
	case flagValue != "":
		return themeIndex(flagValue)
	case os.Getenv(themeEnv) != "":
		index, err := themeIndex(os.Getenv(themeEnv))
		if err != nil {
			return 0, fmt.Errorf("%s: %w", themeEnv, err)
		}
		return index, nil
	case os.Getenv(report.NoColorVariable) != "":
		return themeIndex(monoThemeName)
	}
	return themeIndex(defaultThemeName)
}

func (a app) cycleTheme() app {
	a.theme = (a.theme + 1) % len(themes)
	applyTheme(themes[a.theme].scheme)
	a.response, a.request = a.response.restyled(), a.request.restyled()
	a.status = "theme: " + themes[a.theme].name
	return a
}
