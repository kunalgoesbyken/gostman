package updates

import (
	"bufio"
	"bytes"
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"
)

const (
	badSignature   = "SHA256SUMS is not signed with the Gostman release key"
	versionPrefix  = "# version "
	noSignedLine   = "SHA256SUMS does not say which version it belongs to"
	otherSignedFor = "SHA256SUMS is signed for version %s, not for %s"
)

func parseKey(text string) ed25519.PublicKey {
	decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(text))
	if err != nil || len(decoded) != ed25519.PublicKeySize {
		return nil
	}
	return decoded
}

func verifySigned(key ed25519.PublicKey, message, signature []byte) error {
	if len(key) != ed25519.PublicKeySize || !ed25519.Verify(key, message, signature) {
		return errors.New(badSignature)
	}
	return nil
}

func verifyVersion(sums []byte, version string) error {
	found := false
	lines := bufio.NewScanner(bytes.NewReader(sums))
	for lines.Scan() {
		stated, isVersion := strings.CutPrefix(strings.TrimSpace(lines.Text()), versionPrefix)
		if !isVersion {
			continue
		}
		if strings.TrimSpace(stated) != version {
			return fmt.Errorf(otherSignedFor, stated, version)
		}
		found = true
	}
	if !found {
		return errors.New(noSignedLine)
	}
	return nil
}
