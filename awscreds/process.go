package awscreds

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os/exec"
	"runtime"
	"strings"
	"time"
	"unicode"

	"github.com/kunalgoesbyken/gostman/childproc"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/locales"
)

const (
	processTimeout   = 30 * time.Second
	maxProcessOutput = 1 << 20
	processVersion   = 1
	doubleQuote      = '"'
	singleQuote      = '\''
	backslash        = '\\'
)

type cappedBuffer struct {
	bytes.Buffer
	limit    int
	overflow bool
}

func (b *cappedBuffer) Write(data []byte) (int, error) {
	if b.Len()+len(data) > b.limit {
		b.overflow = true
		return len(data), nil
	}
	return b.Buffer.Write(data)
}

func splitCommand(line string) []string {
	isWindows := runtime.GOOS == "windows"
	var arguments []string
	var current strings.Builder
	var quote rune
	inside := false
	runes := []rune(line)
	for i := 0; i < len(runes); i++ {
		symbol := runes[i]
		switch {
		case quote != 0 && symbol == quote:
			quote = 0
		case quote != 0 && symbol == backslash && !isWindows && quote == doubleQuote && i+1 < len(runes) && (runes[i+1] == doubleQuote || runes[i+1] == backslash):
			i++
			current.WriteRune(runes[i])
		case quote != 0:
			current.WriteRune(symbol)
		case symbol == doubleQuote || (symbol == singleQuote && !isWindows):
			quote, inside = symbol, true
		case symbol == backslash && !isWindows && i+1 < len(runes):
			i++
			current.WriteRune(runes[i])
			inside = true
		case unicode.IsSpace(symbol):
			if inside {
				arguments = append(arguments, current.String())
				current.Reset()
				inside = false
			}
		default:
			current.WriteRune(symbol)
			inside = true
		}
	}
	if inside {
		arguments = append(arguments, current.String())
	}
	return arguments
}

func (s *Source) fromProcess(ctx context.Context, name, line string) (engine.AWSCredentials, error) {
	if !s.commands {
		return engine.AWSCredentials{}, engine.MarkUnavailable(locales.Errorf(locales.EngineAwsCommandsOff, locales.Params{"profile": name}))
	}
	if credentials, found := s.recall(line); found {
		return credentials, nil
	}
	arguments := splitCommand(line)
	if len(arguments) == 0 {
		return engine.AWSCredentials{}, locales.Errorf(locales.EngineAwsCommandOutput, locales.Params{"profile": name})
	}
	ctx, cancel := context.WithTimeout(ctx, processTimeout)
	defer cancel()
	command := exec.CommandContext(ctx, arguments[0], arguments[1:]...)
	childproc.NoWindow(command)
	stdout, stderr := &cappedBuffer{limit: maxProcessOutput}, &cappedBuffer{limit: detailLimit}
	command.Stdout, command.Stderr = stdout, stderr
	if err := command.Run(); err != nil {
		return engine.AWSCredentials{}, commandFailure(name, err, stderr)
	}
	if stdout.overflow {
		return engine.AWSCredentials{}, locales.Errorf(locales.EngineAwsCommandOutput, locales.Params{"profile": name})
	}
	credentials, until, err := readProcessOutput(name, stdout.Bytes())
	if err != nil {
		return engine.AWSCredentials{}, err
	}
	if !until.IsZero() {
		s.keep(line, credentials, until)
	}
	return credentials, nil
}

func commandFailure(name string, err error, stderr *cappedBuffer) error {
	detail := err.Error()
	if message := strings.TrimSpace(stderr.String()); message != "" {
		detail = message
	}
	if errors.Is(err, context.DeadlineExceeded) {
		detail = "it did not finish in " + processTimeout.String()
	}
	return locales.Errorf(locales.EngineAwsCommandFailed, locales.Params{"profile": name, "detail": detail})
}

func readProcessOutput(name string, output []byte) (engine.AWSCredentials, time.Time, error) {
	var payload struct {
		Version         int    `json:"Version"`
		AccessKeyID     string `json:"AccessKeyId"`
		SecretAccessKey string `json:"SecretAccessKey"`
		SessionToken    string `json:"SessionToken"`
		Expiration      string `json:"Expiration"`
	}
	if json.Unmarshal(output, &payload) != nil || payload.Version != processVersion || payload.AccessKeyID == "" || payload.SecretAccessKey == "" {
		return engine.AWSCredentials{}, time.Time{}, locales.Errorf(locales.EngineAwsCommandOutput, locales.Params{"profile": name})
	}
	credentials := engine.AWSCredentials{AccessKey: payload.AccessKeyID, SecretKey: payload.SecretAccessKey, SessionToken: payload.SessionToken}
	if payload.Expiration == "" {
		return credentials, time.Time{}, nil
	}
	until, err := time.Parse(time.RFC3339, payload.Expiration)
	if err != nil {
		return engine.AWSCredentials{}, time.Time{}, locales.Errorf(locales.EngineAwsCommandOutput, locales.Params{"profile": name})
	}
	if !time.Now().Before(until) {
		return engine.AWSCredentials{}, time.Time{}, locales.Errorf(locales.EngineAwsCredentialsExpired, locales.Params{"profile": name})
	}
	return credentials, until, nil
}
