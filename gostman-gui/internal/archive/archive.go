package archive

import (
	"time"

	"github.com/kunalgoesbyken/gostman/responses"
	"gostman-gui/internal/appdata"
)

const (
	collectBatch = 100
	pruneGrace   = time.Minute
)

func keptArchive() responses.Store {
	return responses.Store{Dir: responses.ArchiveIn(appdata.Dir)}
}

func (s *Archive) KeepResponse(record responses.Record, limits responses.Limits) (string, error) {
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

func (s *Archive) KeptResponse(id string) (responses.Record, error) {
	return keptArchive().Read(id)
}

func (s *Archive) CollectResponses(limits responses.Limits) ([]responses.Record, error) {
	archive := keptArchive()
	if err := responses.SaveLimits(archive.Dir, limits); err != nil {
		return nil, err
	}
	records, err := responses.Collect(responses.Store{Dir: responses.InboxIn(appdata.Dir)}, archive, limits, collectBatch)
	if len(records) > 0 {
		return records, nil
	}
	return nil, err
}

func (s *Archive) PruneResponses(kept []string, everything bool) error {
	before := time.Now().Add(-pruneGrace)
	if everything {
		before = time.Now().Add(time.Second)
	}
	return keptArchive().Prune(kept, before)
}

type Archive struct{}

func New() *Archive {
	return &Archive{}
}
