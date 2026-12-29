package secretstore

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"

	"gostman-gui/internal/appdata"
)

func (v *Store) vaultKey() ([]byte, error) {
	key, err := os.ReadFile(v.path(vaultKeyName))
	if errors.Is(err, fs.ErrNotExist) {
		return v.createKey()
	}
	if err != nil {
		return nil, err
	}
	if len(key) != vaultKeyBytes {
		return nil, fmt.Errorf("the secrets key file is damaged: it holds %d bytes instead of %d", len(key), vaultKeyBytes)
	}
	return key, nil
}

func (v *Store) createKey() ([]byte, error) {
	key := make([]byte, vaultKeyBytes)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	return key, appdata.ReplacePrivateFile(v.path(vaultKeyName), key)
}

func (v *Store) cipher() (cipher.AEAD, error) {
	key, err := v.vaultKey()
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func (v *Store) readFile() (map[string]string, error) {
	values := map[string]string{}
	sealed, err := os.ReadFile(v.path(vaultFileName))
	if errors.Is(err, fs.ErrNotExist) || (err == nil && len(sealed) == 0) {
		return values, nil
	}
	if err != nil {
		return nil, err
	}
	aead, err := v.cipher()
	if err != nil {
		return nil, err
	}
	if len(sealed) < aead.NonceSize() {
		return nil, fmt.Errorf("the secrets file is damaged")
	}
	nonce, body := sealed[:aead.NonceSize()], sealed[aead.NonceSize():]
	plain, err := aead.Open(nil, nonce, body, nil)
	if err != nil {
		return nil, fmt.Errorf("the secrets file cannot be decrypted: %w", err)
	}
	if err := json.Unmarshal(plain, &values); err != nil {
		return nil, err
	}
	return values, nil
}

func (v *Store) writeFile(values map[string]string) error {
	plain, err := json.Marshal(values)
	if err != nil {
		return err
	}
	aead, err := v.cipher()
	if err != nil {
		return err
	}
	nonce := make([]byte, aead.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return err
	}
	return appdata.ReplacePrivateFile(v.path(vaultFileName), aead.Seal(nonce, nonce, plain, nil))
}
