package tui

import (
	tea "github.com/charmbracelet/bubbletea"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/runner"
)

type Config struct {
	Root           string
	Source         string
	Stored         runner.Collection
	Policy         engine.Policy
	Environment    string
	Variables      map[string]string
	AllowProtected bool
	Editable       bool
	TrustGit       bool
}

func Run(config Config) error {
	model, err := newApp(config)
	if err != nil {
		return err
	}
	_, err = tea.NewProgram(model, tea.WithAltScreen()).Run()
	return err
}
