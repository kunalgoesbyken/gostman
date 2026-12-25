package window

import (
	"io"
	"io/fs"
	"log"
	"os"
	"path/filepath"

	"github.com/kunalgoesbyken/gostman/responses"
	"gostman-gui/internal/appdata"
)

const (
	webviewProfileFolder = "EBWebView"
	migratingSuffix      = ".migrating"
	profileFolderMode    = 0o700
)

func webviewUserDataFolder() string {
	folder := responses.LocalDataFolder()
	if folder == "" {
		return ""
	}
	if err := os.MkdirAll(folder, profileFolderMode); err != nil {
		log.Printf("the browser data folder could not be created, so the default one is used: %v", err)
		return ""
	}
	if err := moveWebviewProfile(previousWebviewFolder(), folder); err != nil {
		log.Printf("the browser data of the previous version was not copied: %v", err)
	}
	return folder
}

func previousWebviewFolder() string {
	roaming := os.Getenv("APPDATA")
	executable, err := os.Executable()
	if roaming == "" || err != nil {
		return ""
	}
	return filepath.Join(roaming, filepath.Base(executable))
}

func moveWebviewProfile(previous, folder string) error {
	if previous == "" {
		return nil
	}
	source := filepath.Join(previous, webviewProfileFolder)
	target := filepath.Join(folder, webviewProfileFolder)
	if appdata.Exists(target) || !appdata.Exists(source) {
		return nil
	}
	staging := target + migratingSuffix
	if err := os.RemoveAll(staging); err != nil {
		return err
	}
	if err := copyFolder(source, staging); err != nil {
		os.RemoveAll(staging)
		return err
	}
	if err := os.Rename(staging, target); err != nil {
		os.RemoveAll(staging)
		return err
	}
	return nil
}

func copyFolder(source, target string) error {
	return filepath.WalkDir(source, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		relative, err := filepath.Rel(source, path)
		if err != nil {
			return err
		}
		destination := filepath.Join(target, relative)
		if entry.IsDir() {
			return os.MkdirAll(destination, profileFolderMode)
		}
		if !entry.Type().IsRegular() {
			return nil
		}
		return copyFile(path, destination)
	})
}

func copyFile(source, target string) error {
	in, err := os.Open(source)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_EXCL, appdata.PrivateFile)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	if closeErr := out.Close(); err == nil {
		err = closeErr
	}
	return err
}
