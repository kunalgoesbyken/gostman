package main

import (
	"flag"
	"os"
	"strconv"

	"github.com/kunalgoesbyken/gostman/runner"
	"github.com/kunalgoesbyken/gostman/secrets"
)

type secretSources struct {
	process bool
	file    map[string]string
}

func (s *secretSources) lookup(name string) (string, bool) {
	if s.file == nil {
		return os.LookupEnv(name)
	}
	if value, found := os.LookupEnv(name); found && value != "" {
		return value, true
	}
	value, found := s.file[name]
	return value, found
}

func (s *secretSources) use() {
	if !s.process && s.file == nil {
		runner.UseResolver(nil)
		return
	}
	runner.UseResolver(secrets.NewResolver(secrets.Environment(s.lookup).Lookup()))
}

type secretsFile struct {
	sources *secretSources
}

func (secretsFile) String() string {
	return ""
}

func (f secretsFile) Set(path string) error {
	values, err := readEnvFile(path)
	if err != nil {
		return err
	}
	f.sources.file = values
	f.sources.use()
	return nil
}

func secretFlags(flags *flag.FlagSet) {
	sources := &secretSources{}
	allow := func(value string) error {
		enabled, err := strconv.ParseBool(value)
		if err != nil {
			return err
		}
		sources.process = enabled
		sources.use()
		return nil
	}
	flags.BoolFunc("secrets", "", allow)
	flags.BoolFunc("allow-secret-managers", "", allow)
	flags.Var(secretsFile{sources: sources}, "secrets-env-file", "")
}
