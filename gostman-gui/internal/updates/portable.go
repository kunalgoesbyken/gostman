package updates

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"path"

	"github.com/kunalgoesbyken/gostman/versioncheck"
)

const (
	maxEntryBytes = 256 << 20
	missingEntry  = "the downloaded archive has no %s"
	entryTooBig   = "%s in the downloaded archive is larger than %d MB"
)

var cliEntry = path.Join(versioncheck.CliFolder, versioncheck.WindowsCli)

func openVerified(location, digest string) (*zip.Reader, error) {
	content, err := os.ReadFile(location)
	if err != nil {
		return nil, err
	}
	sum := sha256.Sum256(content)
	if received := hex.EncodeToString(sum[:]); received != digest {
		return nil, fmt.Errorf(sumMismatch, digest, received)
	}
	return zip.NewReader(bytes.NewReader(content), int64(len(content)))
}

func extractor(archive *zip.Reader, name string) func(incoming string) error {
	return func(incoming string) error {
		return extractEntry(archive, name, incoming)
	}
}

func replacePortable(staged stagedUpdate, plan installPlan) error {
	archive, err := openVerified(stagedPath(staged), staged.Sha256)
	if err != nil {
		return err
	}
	aside, err := replaceFile(plan.Target, extractor(archive, versioncheck.WindowsApp))
	if err != nil {
		return err
	}
	cli := versioncheck.CliBeside(plan.Target)
	if cli == "" {
		return nil
	}
	if _, err := replaceFile(cli, extractor(archive, cliEntry)); err != nil {
		revertFile(plan.Target, aside)
		return err
	}
	return nil
}

func extractEntry(reader *zip.Reader, name, target string) error {
	for _, entry := range reader.File {
		if entry.Name != name {
			continue
		}
		if entry.UncompressedSize64 > maxEntryBytes {
			return fmt.Errorf(entryTooBig, name, maxEntryBytes>>20)
		}
		source, err := entry.Open()
		if err != nil {
			return err
		}
		defer source.Close()
		return writeLimited(source, name, target)
	}
	return fmt.Errorf(missingEntry, name)
}

func writeLimited(source io.Reader, name, target string) error {
	file, err := os.OpenFile(target, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, updateFileMode)
	if err != nil {
		return err
	}
	written, err := io.Copy(file, io.LimitReader(source, maxEntryBytes+1))
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err == nil && written > maxEntryBytes {
		err = fmt.Errorf(entryTooBig, name, maxEntryBytes>>20)
	}
	if err != nil {
		os.Remove(target)
	}
	return err
}
