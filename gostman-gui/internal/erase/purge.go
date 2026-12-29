package erase

import (
	"errors"
	"fmt"
	"io/fs"
	"os"

	"gostman-gui/internal/appdata"
	"gostman-gui/internal/monitors"
	"gostman-gui/internal/secretconn"
	"gostman-gui/internal/secretstore"
)

const purgeDataFlag = "--purge-data"

func PurgeRequested(args []string) bool {
	return len(args) == 1 && args[0] == purgeDataFlag
}

func purgeData(vault *secretstore.Store) error {
	return appdata.Exclusive(func() error {
		if err := secretconn.Forget(vault); err != nil {
			return err
		}
		if err := monitors.ForgetRuns(); err != nil {
			return err
		}
		if err := appdata.Clear(); err != nil {
			return err
		}
		if err := os.Remove(appdata.Dir); !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		return nil
	})
}

func RunPurge(vault *secretstore.Store) int {
	if err := purgeData(vault); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}
