//go:build !dev && !updatetest

package updates

import "crypto/ed25519"

func releaseSource(key ed25519.PublicKey) updateSource {
	return githubSource(false, key)
}
