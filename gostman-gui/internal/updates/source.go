//go:build !dev && !updatetest

package updates

import "crypto/ed25519"

func releaseSource(keys []ed25519.PublicKey) updateSource {
	return githubSource(false, keys)
}
