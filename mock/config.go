package mock

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"

	"github.com/kunalgoesbyken/gostman/atomicfile"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/workspace"
	"go.yaml.in/yaml/v3"
)

const (
	ConfigFileName = workspace.AgentDirectory + "/mock.yaml"
	maxConfigBytes = 64 << 20

	configMode       = 0o600
	configFolderMode = 0o755
)

type RouteOptions struct {
	Disabled bool     `json:"disabled"`
	Behavior Behavior `json:"behavior"`
}

type Spec struct {
	Title   string   `json:"title"`
	Sources []Source `json:"sources"`
}

type Config struct {
	Settings   Settings                `json:"settings"`
	Spec       Spec                    `json:"spec"`
	Rules      []Rule                  `json:"rules"`
	Routes     map[string]RouteOptions `json:"routes"`
	Selections map[string]string       `json:"selections"`
	Files      engine.FileReader       `json:"-"`
}

func DefaultConfig() Config {
	return Config{
		Settings:   Settings{Port: DefaultPort},
		Spec:       Spec{Sources: []Source{}},
		Rules:      []Rule{},
		Routes:     map[string]RouteOptions{},
		Selections: map[string]string{},
	}
}

func (c Config) compose(sources []Source) []Source {
	composed := make([]Source, 0, len(sources)+len(c.Spec.Sources))
	composed = append(composed, sources...)
	composed = append(composed, c.Spec.Sources...)
	for i := range composed {
		composed[i] = c.apply(composed[i])
	}
	return composed
}

func (c Config) apply(source Source) Source {
	if chosen := c.Selections[source.ID]; chosen != "" {
		source.ExampleID = chosen
	}
	options := c.Routes[source.ID]
	source.Disabled, source.Behavior = options.Disabled, options.Behavior
	return source
}

func LoadConfig(path string) (Config, error) {
	config := DefaultConfig()
	if err := ReadYAMLFile(path, "the mock configuration", &config); err != nil {
		return DefaultConfig(), err
	}
	return config, nil
}

func SaveConfig(path string, config Config) error {
	return WriteYAMLFile(path, "the mock configuration", "mock-*.tmp", config)
}

func ReadYAMLFile(path, subject string, config any) error {
	file, err := os.Open(path)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, maxConfigBytes+1))
	if err != nil {
		return err
	}
	if len(data) > maxConfigBytes {
		return fmt.Errorf("%s is larger than %d MB", subject, maxConfigBytes>>20)
	}
	if err := FromYAML(data, config); err != nil {
		return fmt.Errorf("%s is not valid: %w", subject, err)
	}
	return nil
}

func WriteYAMLFile(path, subject, pattern string, config any) error {
	data, err := ToYAML(config)
	if err != nil {
		return err
	}
	if len(data) > maxConfigBytes {
		return fmt.Errorf("%s is larger than %d MB", subject, maxConfigBytes>>20)
	}
	return atomicfile.Write(path, data, atomicfile.Options{Mode: configMode, Folder: configFolderMode, Pattern: pattern})
}

func ToYAML(config any) ([]byte, error) {
	encoded, err := json.Marshal(config)
	if err != nil {
		return nil, err
	}
	var generic any
	if err := json.Unmarshal(encoded, &generic); err != nil {
		return nil, err
	}
	return yaml.Marshal(generic)
}

func FromYAML(data []byte, config any) error {
	var generic any
	if err := yaml.Unmarshal(data, &generic); err != nil {
		return err
	}
	encoded, err := json.Marshal(generic)
	if err != nil {
		return err
	}
	return json.Unmarshal(encoded, config)
}
