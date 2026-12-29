package appdata

import (
	"fmt"
	"os"
	"time"
)

var announcer = func(string) {}

func SetAnnouncer(announce func(string)) {
	announcer = announce
}

func Announce(notice string) {
	announcer(notice)
}

func asideName(path string) string {
	base := path + corruptSuffix + "-" + time.Now().UTC().Format(backupStampLayout)
	aside := base
	for attempt := 1; Exists(aside); attempt++ {
		aside = fmt.Sprintf("%s.%d", base, attempt)
	}
	return aside
}

func SetAside(path string) (string, error) {
	aside := asideName(path)
	return aside, os.Rename(path, aside)
}

func keepCopy(path string, content []byte) (string, error) {
	aside := asideName(path)
	return aside, os.WriteFile(aside, content, PrivateFile)
}
