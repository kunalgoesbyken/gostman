package erase

import (
	"fmt"
	"os"
	"path/filepath"

	"gostman-gui/internal/appdata"
	"gostman-gui/internal/secretconn"
	"gostman-gui/internal/secretstore"
)

const purgeDataFlag = "--purge-data"

func PurgeRequested(args []string) bool {
	return len(args) == 1 && args[0] == purgeDataFlag
}

func purgeData(vault *secretstore.Store) error {
	if !filepath.IsAbs(appdata.Dir) || filepath.Base(appdata.Dir) != "Gostman" {
		return fmt.Errorf("refusing to delete %q: it is not the Gostman data folder", appdata.Dir)
	}
	return appdata.Exclusive(func() error {
		if err := secretconn.Forget(vault); err != nil {
			return err
		}
		return os.RemoveAll(appdata.Dir)
	})
}

func RunPurge(vault *secretstore.Store) int {
	if err := purgeData(vault); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}
