package updates

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/childproc"
	"gostman-gui/internal/appdata"
)

const (
	bundleName     = "Gostman.app"
	previousBundle = "previous.app"
	bundleBinaries = "Contents/MacOS"
	missingBundle  = "the downloaded archive has no Gostman.app"
	copyMismatch   = "the file changed while it was being copied"
	archiveCopy    = "update.zip"
	noFreeAside    = "no free name to move %s aside; close the programs that use it and try again"
	maxAsides      = 64
)

func copyInto(source, target, digest string) error {
	from, err := os.Open(source)
	if err != nil {
		return err
	}
	defer from.Close()
	to, err := os.OpenFile(target, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, updateFileMode)
	if err != nil {
		return err
	}
	hash := sha256.New()
	_, err = io.Copy(io.MultiWriter(to, hash), from)
	if err == nil {
		err = to.Sync()
	}
	if closeErr := to.Close(); err == nil {
		err = closeErr
	}
	if err == nil && hex.EncodeToString(hash.Sum(nil)) != digest {
		err = errors.New(copyMismatch)
	}
	if err != nil {
		os.Remove(target)
		return err
	}
	return os.Chmod(target, updateFileMode)
}

func asideName(target string, attempt int) string {
	if attempt == 0 {
		return target + replacedSuffix
	}
	return fmt.Sprintf("%s%s.%d", target, replacedSuffix, attempt)
}

func freeAside(target string) (string, error) {
	for attempt := range maxAsides {
		aside := asideName(target, attempt)
		os.Remove(aside)
		if !appdata.Exists(aside) {
			return aside, nil
		}
	}
	return "", fmt.Errorf(noFreeAside, target)
}

func replaceFile(target string, fill func(incoming string) error) (string, error) {
	incoming := target + incomingSuffix
	if err := fill(incoming); err != nil {
		return "", err
	}
	aside := ""
	if appdata.Exists(target) {
		var err error
		if aside, err = freeAside(target); err != nil {
			os.Remove(incoming)
			return "", err
		}
		if err := os.Rename(target, aside); err != nil {
			os.Remove(incoming)
			return "", err
		}
	}
	if err := os.Rename(incoming, target); err != nil {
		if aside != "" {
			os.Rename(aside, target)
		}
		os.Remove(incoming)
		return "", err
	}
	return aside, nil
}

func replaceAppImage(staged stagedUpdate, plan installPlan) error {
	_, err := replaceFile(plan.Target, func(incoming string) error {
		return copyInto(stagedPath(staged), incoming, staged.Sha256)
	})
	return err
}

func revertFile(target, aside string) {
	os.Remove(target)
	if aside != "" {
		os.Rename(aside, target)
	}
}

func isAsideName(entry, name string) bool {
	rest, found := strings.CutPrefix(entry, name+replacedSuffix)
	if !found || rest == "" {
		return found
	}
	attempt, numbered := strings.CutPrefix(rest, ".")
	_, err := strconv.ParseUint(attempt, 10, 8)
	return numbered && err == nil
}

func discardAsides(target string) {
	os.Remove(target + incomingSuffix)
	dir, name := filepath.Split(target)
	entries, err := os.ReadDir(filepath.Clean(dir))
	if err != nil {
		return
	}
	for _, entry := range entries {
		if isAsideName(entry.Name(), name) {
			os.Remove(filepath.Join(dir, entry.Name()))
		}
	}
}

func runQuietly(name string, args ...string) error {
	command := exec.Command(name, args...)
	childproc.NoWindow(command)
	return command.Run()
}

func replaceBundle(archive, bundle, digest string) error {
	staging := filepath.Join(filepath.Dir(bundle), bundleStaging)
	if err := os.RemoveAll(staging); err != nil {
		return err
	}
	if err := os.MkdirAll(staging, updateFolderMode); err != nil {
		return err
	}
	verified := filepath.Join(staging, archiveCopy)
	if err := copyInto(archive, verified, digest); err != nil {
		return err
	}
	if err := runQuietly("/usr/bin/ditto", "-x", "-k", verified, staging); err != nil {
		return err
	}
	fresh := filepath.Join(staging, bundleName)
	if !appdata.Exists(filepath.Join(fresh, bundleBinaries)) {
		return errors.New(missingBundle)
	}
	runQuietly("/usr/bin/xattr", "-dr", "com.apple.quarantine", fresh)
	aside := filepath.Join(staging, previousBundle)
	if err := os.Rename(bundle, aside); err != nil {
		return err
	}
	if err := os.Rename(fresh, bundle); err != nil {
		os.Rename(aside, bundle)
		return err
	}
	return nil
}
