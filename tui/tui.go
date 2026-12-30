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
	Theme          string
	HistoryEntries int
	Notice         string
	SignIn         engine.Token
	Keep           func(runner.Request, engine.Response)
	Run            runner.Options
	Warnings       *Warnings
}

func Run(config Config) error {
	model, err := newApp(config)
	if err != nil {
		return err
	}
	config.Warnings.begin()
	defer config.Warnings.end()
	_, err = tea.NewProgram(model, tea.WithAltScreen(), tea.WithMouseCellMotion()).Run()
	return err
}
