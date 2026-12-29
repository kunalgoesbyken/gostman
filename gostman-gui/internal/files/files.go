package files

import (
	"encoding/base64"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/kunalgoesbyken/gostman/atomicfile"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"gostman-gui/internal/core"
)

const exportMode = 0o644

type Files struct {
	core *core.Core
}

func New(app *core.Core) *Files {
	return &Files{core: app}
}

func (f *Files) SaveFile(suggestedName, base64Data string) (bool, error) {
	content, err := base64.StdEncoding.DecodeString(base64Data)
	if err != nil {
		return false, fmt.Errorf("file content is not valid base64: %w", err)
	}
	path, err := wailsruntime.SaveFileDialog(f.core.Context(), wailsruntime.SaveDialogOptions{DefaultFilename: safeFileName(suggestedName)})
	if err != nil || path == "" {
		return false, err
	}
	return true, atomicfile.Write(path, content, atomicfile.Options{Mode: exportMode})
}

func (f *Files) PickFile(title string) (string, error) {
	return wailsruntime.OpenFileDialog(f.core.Context(), wailsruntime.OpenDialogOptions{Title: title})
}

func safeFileName(name string) string {
	base := filepath.Base(filepath.FromSlash(strings.ReplaceAll(name, `\`, "/")))
	if strings.Trim(base, ". ") == "" || base == string(filepath.Separator) {
		return "download"
	}
	return base
}
