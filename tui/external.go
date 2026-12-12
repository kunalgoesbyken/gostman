package tui

import (
	"os"
	"os/exec"
	"runtime"
	"strings"
	"unicode"

	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	tempPattern       = "gostman-*"
	textExtension     = ".txt"
	jsonExtension     = ".json"
	windowsEditor     = "notepad"
	unixEditor        = "vi"
	externalFieldOnly = "ctrl+e works in the headers and body fields"
	loadedFromEditor  = "loaded from the editor"
)

type editedMsg struct {
	text string
	err  error
}

func defaultEditor() string {
	if runtime.GOOS == "windows" {
		return windowsEditor
	}
	return unixEditor
}

func editorSetting() string {
	for _, name := range []string{"EDITOR", "VISUAL"} {
		if setting := strings.TrimSpace(os.Getenv(name)); setting != "" {
			return setting
		}
	}
	return defaultEditor()
}

func editorWords(setting string) []string {
	if _, err := os.Stat(setting); err == nil {
		return []string{setting}
	}
	var words []string
	var word strings.Builder
	var quote rune
	started := false
	for _, character := range setting {
		switch {
		case quote != 0 && character == quote:
			quote = 0
		case quote != 0:
			word.WriteRune(character)
		case character == '"' || character == '\'':
			quote, started = character, true
		case unicode.IsSpace(character):
			if started {
				words, started = append(words, word.String()), false
				word.Reset()
			}
		default:
			word.WriteRune(character)
			started = true
		}
	}
	if started {
		words = append(words, word.String())
	}
	return words
}

func editorCommand(path string) *exec.Cmd {
	words := editorWords(editorSetting())
	return exec.Command(words[0], append(words[1:], path)...)
}

func settled(edited, original string) string {
	edited = strings.ReplaceAll(edited, "\r\n", "\n")
	if strings.HasSuffix(original, "\n") {
		return edited
	}
	return strings.TrimSuffix(edited, "\n")
}

func failedEdit(err error) tea.Cmd {
	return func() tea.Msg { return editedMsg{err: err} }
}

func editExternally(text, extension string) tea.Cmd {
	file, err := os.CreateTemp("", tempPattern+extension)
	if err != nil {
		return failedEdit(err)
	}
	path := file.Name()
	_, writeErr := file.WriteString(text)
	if closeErr := file.Close(); writeErr == nil {
		writeErr = closeErr
	}
	if writeErr != nil {
		_ = os.Remove(path)
		return failedEdit(writeErr)
	}
	return tea.ExecProcess(editorCommand(path), func(runErr error) tea.Msg {
		defer os.Remove(path)
		if runErr != nil {
			return editedMsg{err: runErr}
		}
		edited, err := os.ReadFile(path)
		return editedMsg{text: settled(string(edited), text), err: err}
	})
}

func (e editor) externalExtension() string {
	if e.fields[e.focus] == fieldBody && e.bodyType == engine.BodyJSON {
		return jsonExtension
	}
	return textExtension
}

func (e editor) external() (string, string, bool) {
	switch e.fields[e.focus] {
	case fieldHeaders:
		return e.headers.Value(), e.externalExtension(), true
	case fieldBody:
		return e.body.Value(), e.externalExtension(), true
	}
	return "", "", false
}

func (e editor) replaced(text string) editor {
	switch e.fields[e.focus] {
	case fieldHeaders:
		e.headers.SetValue(text)
	case fieldBody:
		e.body.SetValue(text)
	}
	return e
}

func (p requestPane) external() (requestPane, tea.Cmd) {
	text, extension, ok := p.edit.external()
	if !ok {
		return p.refuse(externalFieldOnly), nil
	}
	return p, editExternally(text, extension)
}

func (p requestPane) edited(msg editedMsg) requestPane {
	if p.mode != modeEditing || msg.err != nil {
		return p
	}
	p.edit = p.edit.replaced(msg.text)
	p.notice = good.Render(loadedFromEditor)
	return p
}
