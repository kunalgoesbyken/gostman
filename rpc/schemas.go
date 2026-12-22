package rpc

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/engine/lru"
	"google.golang.org/grpc/metadata"
	"google.golang.org/protobuf/reflect/protoregistry"
)

const (
	compiledCacheSize   = 8
	reflectedCacheSize  = 16
	reflectedSchemaLife = 30 * time.Second

	allServices = ""
)

type rootRead struct {
	path   string
	digest string
}

type rootObserver struct {
	mu    sync.Mutex
	reads []rootRead
}

func (o *rootObserver) note(path, digest string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	o.reads = append(o.reads, rootRead{path, digest})
}

type compiledSchema struct {
	files *protoregistry.Files
	reads []rootRead
}

func (c compiledSchema) current(read engine.FileReader) bool {
	for _, observed := range c.reads {
		if read == nil || digestOf(read, observed.path) != observed.digest {
			return false
		}
	}
	return true
}

func digestOf(read engine.FileReader, path string) string {
	data, err := read(path)
	switch {
	case errors.Is(err, os.ErrNotExist):
		return ""
	case err != nil:
		return "unreadable"
	}
	return sum(data)
}

func sum(data []byte) string {
	digest := sha256.Sum256(data)
	return hex.EncodeToString(digest[:])
}

var compiledSchemas = struct {
	sync.Mutex
	known *lru.Cache[string, compiledSchema]
}{known: lru.New[string, compiledSchema](compiledCacheSize, nil)}

func compiledKey(protos []ProtoFile, roots []string, imports []ProtoFile) string {
	var key strings.Builder
	for _, group := range [][]ProtoFile{protos, imports} {
		for _, file := range group {
			key.WriteString(sum([]byte(file.Name)) + sum([]byte(file.Content)))
		}
		key.WriteByte('|')
	}
	key.WriteString(strings.Join(roots, "\x00"))
	return sum([]byte(key.String()))
}

type reflectedKey struct {
	connection poolKey
	metadata   string
	service    string
}

type reflectedSchema struct {
	files   *protoregistry.Files
	expires time.Time
}

var reflectedSchemas = struct {
	sync.Mutex
	known *lru.Cache[reflectedKey, reflectedSchema]
}{known: lru.New[reflectedKey, reflectedSchema](reflectedCacheSize, nil)}

func metadataDigest(outgoing metadata.MD) string {
	keys := make([]string, 0, len(outgoing))
	for key := range outgoing {
		keys = append(keys, key)
	}
	slices.Sort(keys)
	var text strings.Builder
	for _, key := range keys {
		text.WriteString(key + "\x00" + strings.Join(outgoing[key], "\x01") + "\x02")
	}
	return sum([]byte(text.String()))
}

func (s *session) reflectedKey(service string) (reflectedKey, bool) {
	if s.lease.key == nil {
		return reflectedKey{}, false
	}
	return reflectedKey{connection: *s.lease.key, metadata: metadataDigest(s.metadata), service: service}, true
}

func recallReflected(key reflectedKey) (*protoregistry.Files, bool) {
	reflectedSchemas.Lock()
	defer reflectedSchemas.Unlock()
	for _, candidate := range []reflectedKey{{key.connection, key.metadata, allServices}, key} {
		if schema, found := reflectedSchemas.known.Get(candidate); found {
			if time.Now().Before(schema.expires) {
				return schema.files, true
			}
			reflectedSchemas.known.Delete(candidate)
		}
	}
	return nil, false
}

func rememberReflected(key reflectedKey, files *protoregistry.Files) {
	reflectedSchemas.Lock()
	defer reflectedSchemas.Unlock()
	reflectedSchemas.known.Put(key, reflectedSchema{files: files, expires: time.Now().Add(reflectedSchemaLife)})
}
