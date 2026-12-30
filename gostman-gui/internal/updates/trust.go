package updates

import (
	"crypto/ed25519"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"gostman-gui/internal/appdata"
)

const (
	stagedOtherPlan = "the staged update was not made for this installation"
	sumsTooBig      = "the saved %s is larger than %d bytes"
)

func stagedFolder(staged stagedUpdate) string {
	return filepath.Join(updatesFolder(), staged.Version)
}

func saveSignedSums(staged stagedUpdate, sums, signature []byte) error {
	if err := os.WriteFile(filepath.Join(stagedFolder(staged), checksumsAsset), sums, appdata.PrivateFile); err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(stagedFolder(staged), signatureAsset), signature, appdata.PrivateFile)
}

func readSaved(staged stagedUpdate, name string) ([]byte, error) {
	file, err := os.Open(filepath.Join(stagedFolder(staged), name))
	if err != nil {
		return nil, err
	}
	defer file.Close()
	content, err := io.ReadAll(io.LimitReader(file, maxChecksumBytes+1))
	if err != nil {
		return nil, err
	}
	if len(content) > maxChecksumBytes {
		return nil, fmt.Errorf(sumsTooBig, name, maxChecksumBytes)
	}
	return content, nil
}

func verifyStaged(staged stagedUpdate, plan installPlan, keys []ed25519.PublicKey) error {
	if staged.Method != plan.Method || staged.Asset != plan.Asset || (staged.Companion != "" && staged.Companion != plan.Companion) {
		return errors.New(stagedOtherPlan)
	}
	sums, err := readSaved(staged, checksumsAsset)
	if err != nil {
		return err
	}
	signature, err := readSaved(staged, signatureAsset)
	if err != nil {
		return err
	}
	if err := verifySigned(keys, sums, signature); err != nil {
		return err
	}
	if err := verifyVersion(sums, staged.Version); err != nil {
		return err
	}
	if err := verifyFile(sums, staged.Asset, stagedPath(staged), staged.Sha256); err != nil {
		return err
	}
	if staged.Companion == "" {
		return nil
	}
	return verifyFile(sums, staged.Companion, companionPath(staged), staged.CompanionSha256)
}

func verifyFile(sums []byte, asset, path, recorded string) error {
	signed, err := checksumIn(sums, asset)
	if err != nil {
		return err
	}
	if signed != recorded {
		return fmt.Errorf(sumMismatch, signed, recorded)
	}
	digest, err := fileDigest(path)
	if err != nil {
		return err
	}
	if digest != signed {
		return fmt.Errorf(sumMismatch, signed, digest)
	}
	return nil
}
