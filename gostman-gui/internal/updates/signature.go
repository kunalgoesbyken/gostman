package updates

import (
	"bufio"
	"bytes"
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"fmt"
	"slices"
	"strings"
)

const (
	badSignature   = "SHA256SUMS is not signed with the Gostman release key"
	versionPrefix  = "# version "
	noSignedLine   = "SHA256SUMS does not say which version it belongs to"
	otherSignedFor = "SHA256SUMS is signed for version %s, not for %s"
)

func parseKeys(text string) []ed25519.PublicKey {
	var keys []ed25519.PublicKey
	for _, line := range strings.Split(text, "\n") {
		decoded, err := base64.StdEncoding.DecodeString(strings.TrimSpace(line))
		if err == nil && len(decoded) == ed25519.PublicKeySize {
			keys = append(keys, decoded)
		}
	}
	return keys
}

func verifySigned(keys []ed25519.PublicKey, message, signature []byte) error {
	if !slices.ContainsFunc(keys, func(key ed25519.PublicKey) bool { return ed25519.Verify(key, message, signature) }) {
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
