package awscreds

import (
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	envCredentialsFile = "AWS_SHARED_CREDENTIALS_FILE"
	envConfigFile      = "AWS_CONFIG_FILE"
	awsFolder          = ".aws"
	credentialsName    = "credentials"
	configName         = "config"
	homePrefix         = "~"
	maxFileBytes       = 4 << 20
)

type profiles struct {
	named    map[string]settings
	sessions map[string]settings
	paths    []string
}

func awsPath(variable, name string) (string, error) {
	home, err := os.UserHomeDir()
	if value := os.Getenv(variable); value != "" {
		if rest, isHome := strings.CutPrefix(value, homePrefix); isHome && err == nil && (rest == "" || rest[0] == '/' || rest[0] == filepath.Separator) {
			return filepath.Join(home, rest), nil
		}
		return value, nil
	}
	if err != nil {
		return "", err
	}
	return filepath.Join(home, awsFolder, name), nil
}

func readSettingsFile(path string) (string, error) {
	file, err := os.Open(path)
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", unreadable(path, err)
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxFileBytes+1))
	if err != nil {
		return "", unreadable(path, err)
	}
	if len(data) > maxFileBytes {
		return "", unreadable(path, locales.Errorf(locales.EngineAwsFileTooLarge, locales.Params{"size": maxFileBytes >> 20}))
	}
	return string(data), nil
}

func unreadable(path string, err error) error {
	return locales.Errorf(locales.EngineAwsFileUnreadable, locales.Params{"path": path, "detail": err.Error()})
}

func loadProfiles() (profiles, error) {
	configPath, err := awsPath(envConfigFile, configName)
	if err != nil {
		return profiles{}, err
	}
	credentialsPath, err := awsPath(envCredentialsFile, credentialsName)
	if err != nil {
		return profiles{}, err
	}
	configText, err := readSettingsFile(configPath)
	if err != nil {
		return profiles{}, err
	}
	credentialsText, err := readSettingsFile(credentialsPath)
	if err != nil {
		return profiles{}, err
	}
	loaded := profiles{named: map[string]settings{}, sessions: map[string]settings{}, paths: []string{configPath, credentialsPath}}
	for header, values := range parseINI(configText) {
		switch kind, name := configSection(header); kind {
		case kindProfile:
			loaded.named[name] = values
		case kindSSOSession:
			loaded.sessions[name] = values
		}
	}
	for header, values := range parseINI(credentialsText) {
		merged := settings{}
		for key, value := range loaded.named[header] {
			merged[key] = value
		}
		for key, value := range values {
			merged[key] = value
		}
		loaded.named[header] = merged
	}
	return loaded, nil
}
