package appdata

import (
	"encoding/json"
	"fmt"
	"path/filepath"
	"sync"

	"github.com/google/uuid"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const DefaultEnvironmentName = "Default"

var (
	jsonfilePath = filepath.Join(Dir, "gostman.json")
	dataMutex    sync.RWMutex
)

func writeData(data SavedData) error {
	encoded, err := json.Marshal(storedData{SavedData: data})
	if err != nil {
		return fmt.Errorf("failed to encode data: %w", err)
	}
	return writeDataFile(encoded)
}

func writeDataFile(encoded []byte) error {
	return writeAtomic(jsonfilePath, "data file", encoded, true)
}

func Mutate(mutate func(data *SavedData)) error {
	dataMutex.Lock()
	defer dataMutex.Unlock()

	stored, err := readStored()
	if err != nil {
		return err
	}
	mutate(&stored.SavedData)
	return writeStored(stored)
}

func Exclusive(run func() error) error {
	dataMutex.Lock()
	defer dataMutex.Unlock()
	return run()
}

func WriteEmpty() error {
	return writeStored(storedData{})
}

func Leftovers() []string {
	damaged, _ := filepath.Glob(jsonfilePath + corruptSuffix + "-*")
	return append(sectionFiles(), damaged...)
}

func withDefaultEnvironment(data SavedData) SavedData {
	if len(data.Environments) == 0 {
		variables := data.Variables
		if variables == "" {
			variables = "{}"
		}
		data.Environments = []workspace.Environment{{Id: uuid.NewString(), Name: DefaultEnvironmentName, Variables: variables}}
	}
	if !hasEnvironment(data.Environments, data.ActiveEnvironmentId) {
		data.ActiveEnvironmentId = data.Environments[0].Id
	}
	data.Variables = ""
	return data
}

func hasEnvironment(environments []workspace.Environment, id string) bool {
	for _, environment := range environments {
		if environment.Id == id {
			return true
		}
	}
	return false
}

func Read(collect func(SavedData) (SavedData, error)) (SavedData, error) {
	dataMutex.RLock()
	defer dataMutex.RUnlock()

	stored, err := readStored()
	if err != nil {
		return SavedData{}, err
	}
	data, err := collect(stored.SavedData)
	if err != nil {
		return SavedData{}, err
	}
	data.History = loadSection[HistoryEntry](historySection, stored)
	data.Cookies = loadSection[engine.CookieInfo](cookiesSection, stored)
	return withDefaultEnvironment(data), nil
}
