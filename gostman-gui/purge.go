package main

import (
	"fmt"
	"os"
	"path/filepath"
)

const purgeDataFlag = "--purge-data"

func purgeRequested(args []string) bool {
	return len(args) == 1 && args[0] == purgeDataFlag
}

func purgeData() error {
	if !filepath.IsAbs(appFolder) || filepath.Base(appFolder) != "Gostman" {
		return fmt.Errorf("refusing to delete %q: it is not the Gostman data folder", appFolder)
	}
	dataMutex.Lock()
	defer dataMutex.Unlock()
	if err := forgetSecrets(); err != nil {
		return err
	}
	return os.RemoveAll(appFolder)
}

func runPurge() int {
	if err := purgeData(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}
