package workspace

import (
	"crypto/rand"
	"encoding/hex"
	"strings"
)

const (
	idKey       = "id"
	idBytes     = 16
	hexDigits   = "0123456789abcdef"
	idHexLength = idBytes * 2
)

func newWorkspaceId() (string, error) {
	random := make([]byte, idBytes)
	if _, err := rand.Read(random); err != nil {
		return "", err
	}
	return hex.EncodeToString(random), nil
}

func isWorkspaceId(text string) bool {
	if len(text) != idHexLength {
		return false
	}
	for _, character := range text {
		if !strings.ContainsRune(hexDigits, character) {
			return false
		}
	}
	return true
}

func (w *Workspace) ID() (string, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	root, err := w.readManifest()
	if err != nil {
		return "", err
	}
	var failure error
	id := readFields(root, manifestKeys, &failure).text(idKey)
	if failure != nil || !isWorkspaceId(id) {
		return "", failure
	}
	return id, nil
}
