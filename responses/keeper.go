package responses

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io/fs"
	"sync"
	"time"

	"github.com/kunalgoesbyken/gostman/engine"
)

const (
	pruneEvery  = 50
	groupLength = 8
)

type Keeper struct {
	mu     sync.Mutex
	inbox  Store
	limits Limits
	source Source
	writes int
	warn   func(error)
	warned bool
}

type requestKey struct {
	ID     string `json:"id"`
	Method string `json:"method"`
	URL    string `json:"url"`
}

func NewKeeper(source Source, warn func(error)) *Keeper {
	data := DataFolder()
	return &Keeper{inbox: Store{Dir: InboxIn(data)}, limits: ReadLimits(ArchiveIn(data)), source: source, warn: warn}
}

func groupOf(request json.RawMessage) string {
	var key requestKey
	_ = json.Unmarshal(request, &key)
	name := "call:" + key.Method + " " + key.URL
	if key.ID != "" {
		name = "id:" + key.ID
	}
	sum := sha256.Sum256([]byte(name))
	return hex.EncodeToString(sum[:])[:groupLength]
}

func (k *Keeper) Keep(request any, response engine.Response) {
	if k == nil || !Keepable(response) {
		return
	}
	at := time.Now()
	encoded, err := json.Marshal(request)
	if err != nil {
		k.report(err)
		return
	}
	response.Original = ""
	record := Record{ID: NewID(at, groupOf(encoded)), At: Stamp(at), Source: k.source, Request: encoded, Response: response}
	record.Fit(k.limits)
	k.mu.Lock()
	defer k.mu.Unlock()
	err = k.inbox.Write(record)
	k.writes++
	if err == nil && k.writes%pruneEvery == 0 {
		err = prune(k.inbox, k.limits)
	}
	k.report(err)
}

func (k *Keeper) Close() {
	if k == nil {
		return
	}
	k.mu.Lock()
	defer k.mu.Unlock()
	if k.writes > 0 {
		k.report(prune(k.inbox, k.limits))
	}
}

func (k *Keeper) report(err error) {
	if err == nil || k.warned || k.warn == nil {
		return
	}
	k.warned = true
	k.warn(err)
}

func prune(store Store, limits Limits) error {
	ids, err := store.IDs()
	if err != nil {
		return err
	}
	store.dropLeftovers()
	limits = limits.orDefaults()
	counted := map[string]int{}
	kept := 0
	var dropped []string
	for index := len(ids) - 1; index >= 0; index-- {
		id := ids[index]
		group := groupOfID(id)
		counted[group]++
		if counted[group] > limits.PerRequest || kept >= limits.Total {
			dropped = append(dropped, id)
			continue
		}
		kept++
	}
	return store.Delete(dropped...)
}

func Collect(inbox, archive Store, limits Limits, batch int) ([]Record, error) {
	ids, err := inbox.IDs()
	if err != nil {
		return nil, err
	}
	if len(ids) > batch {
		ids = ids[:batch]
	}
	collected := make([]Record, 0, len(ids))
	for _, id := range ids {
		record, err := inbox.Read(id)
		var pathError *fs.PathError
		if errors.As(err, &pathError) {
			continue
		}
		if err != nil {
			_ = inbox.Delete(id)
			continue
		}
		record.Fit(limits)
		if err := archive.Write(record); err != nil {
			return collected, err
		}
		_ = inbox.Delete(id)
		record.Response.Body = ""
		collected = append(collected, record)
	}
	return collected, nil
}
