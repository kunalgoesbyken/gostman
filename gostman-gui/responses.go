package main

import (
	"time"

	"github.com/kunalgoesbyken/gostman/responses"
)

const (
	collectBatch = 100
	pruneGrace   = time.Minute
)

func keptArchive() responses.Store {
	return responses.Store{Dir: responses.ArchiveIn(appFolder)}
}

func (a *App) KeepResponse(record responses.Record, limits responses.Limits) (string, error) {
	at := time.Now()
	record.ID, record.At = responses.NewID(at, ""), responses.Stamp(at)
	record.Source = responses.Source{Kind: responses.SourceApp}
	record.Fit(limits)
	archive := keptArchive()
	if err := responses.SaveLimits(archive.Dir, limits); err != nil {
		return "", err
	}
	return record.ID, archive.Write(record)
}

func (a *App) KeptResponse(id string) (responses.Record, error) {
	return keptArchive().Read(id)
}

func (a *App) CollectResponses(limits responses.Limits) ([]responses.Record, error) {
	archive := keptArchive()
	if err := responses.SaveLimits(archive.Dir, limits); err != nil {
		return nil, err
	}
	return responses.Collect(responses.Store{Dir: responses.InboxIn(appFolder)}, archive, limits, collectBatch)
}

func (a *App) PruneResponses(kept []string, everything bool) error {
	before := time.Now().Add(-pruneGrace)
	if everything {
		before = time.Now().Add(time.Second)
	}
	return keptArchive().Prune(kept, before)
}
