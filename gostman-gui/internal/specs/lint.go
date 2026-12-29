package specs

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/kunalgoesbyken/gostman/openapi"
	"github.com/kunalgoesbyken/gostman/openapi/lint"
)

func (s *Specs) workspaceLintConfig() (string, error) {
	folder := s.coll.OpenFolder()
	if folder == nil {
		return "", nil
	}
	data, err := os.ReadFile(filepath.Join(folder.Root(), lint.ConfigFileName))
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	return string(data), err
}

func (s *Specs) LintSpec(query lint.Query) lint.Reply {
	if query.Config == "" {
		config, err := s.workspaceLintConfig()
		if err != nil {
			return lint.Reply{Error: err.Error()}
		}
		query.Config = config
	}
	return lint.Handle(s.core.Context(), query, openapi.Options{Policy: s.net.Policy(), AllowFiles: true})
}
