package main

import (
	"context"
	"crypto/rand"
	"fmt"
	"os"

	"github.com/kunalgoesbyken/gostman/agent"
	"github.com/kunalgoesbyken/gostman/engine"
	"github.com/kunalgoesbyken/gostman/kerberos"
	"github.com/kunalgoesbyken/gostman/loader"
	"github.com/kunalgoesbyken/gostman/loopback"
	"github.com/kunalgoesbyken/gostman/mcp"
	"github.com/kunalgoesbyken/gostman/versioncheck"
)

const (
	tokenVariable = "GOSTMAN_MCP_TOKEN"
	shortestToken = 24

	replacedNote = "This gostman mcp server started from an older copy of gostman, which was replaced on disk after it started. " +
		"Tell the developer to restart this server (restart the agent or reload its MCP servers) to use the new version."
	olderInstructions = " Note for the developer: %s."
)

type serving struct {
	settings agent.Settings
	listen   int
	kerberos bool
	network  *networkSettings
}

func parseServing(arguments []string) (serving, error) {
	parsed := serving{settings: agent.Settings{Variables: map[string]string{}}}
	settings := &parsed.settings
	var timeout timeoutFlag
	var envFile string
	var exposed tagFlag
	flags := newFlagSet("mcp")
	flags.StringVar(&settings.Root, "workspace", currentFolder, "")
	flags.StringVar(&settings.Environment, "env", "", "")
	flags.BoolVar(&settings.AllowProtected, "allow-protected", false, "")
	settings.Secrets = variableFlags(flags, settings.Variables)
	flags.StringVar(&envFile, "env-file", "", "")
	flags.BoolVar(&settings.Policy.BlockPrivate, "block-private", false, "")
	flags.Func("allow-host", "", func(host string) error {
		settings.AllowedHosts = append(settings.AllowedHosts, host)
		return nil
	})
	flags.Var(&exposed, "expose-tag", "")
	flags.Var(&timeout, "timeout", "")
	flags.BoolVar(&settings.Insecure, "insecure", false, "")
	flags.BoolVar(&parsed.kerberos, "allow-kerberos", false, "")
	flags.IntVar(&parsed.listen, "listen", 0, "")
	sessionFlag(flags, &settings.Session)
	keepFlag(flags, &settings.Keep, true)
	parsed.network = networkFlags(flags)
	var signIn signInFlags
	signIn.register(flags)
	if err := flags.Parse(arguments); err != nil {
		return parsed, err
	}
	var err error
	if settings.SignIn, err = signIn.token(); err != nil {
		return parsed, err
	}
	if flags.NArg() > 0 {
		return parsed, fmt.Errorf("unexpected argument %q", flags.Arg(0))
	}
	if err := loopback.CheckPort(parsed.listen); err != nil {
		return parsed, fmt.Errorf("--listen: %w", err)
	}
	if err := mergeSecretEnvFile(envFile, settings.Variables, settings.Secrets); err != nil {
		return parsed, err
	}
	settings.Timeout = timeout.duration()
	settings.ExposeTags = exposed
	return parsed, parsed.network.check()
}

func (s *serving) connect() error {
	if info, err := os.Stat(s.settings.Root); err != nil || !info.IsDir() {
		return fmt.Errorf("%s is not a folder; --workspace takes the folder that holds gostman.yaml, which \"gostman init\" creates", s.settings.Root)
	}
	stored, err := loader.Load(s.settings.Root)
	if err != nil {
		return err
	}
	if s.kerberos {
		s.settings.Policy.Kerberos = kerberos.Open
	} else {
		s.settings.Policy.KerberosRefusal = engine.ErrKerberosAgentOff
	}
	s.settings.Policy.ProxyOverrides = true
	s.settings.Policy.Network, err = s.network.network(stored)
	return err
}

func bearerToken() (token string, generated bool, err error) {
	token = os.Getenv(tokenVariable)
	if token == "" {
		return rand.Text(), true, nil
	}
	if len(token) < shortestToken {
		return "", false, fmt.Errorf("%s must be at least %d characters long", tokenVariable, shortestToken)
	}
	return token, false, nil
}

func tokenAdvice(token string, generated bool) string {
	if generated {
		return fmt.Sprintf("send the header \"Authorization: Bearer %s\"", token)
	}
	return fmt.Sprintf("send the header \"Authorization: Bearer\" with the token from %s", tokenVariable)
}

func serveHTTP(server *mcp.Server, port int, stderr *os.File) error {
	token, generated, err := bearerToken()
	if err != nil {
		return err
	}
	listener, err := loopback.Listen(port)
	if err != nil {
		return err
	}
	fmt.Fprintf(stderr, "%s: serving MCP at http://%s%s\n", programName, listener.Addr(), mcp.Endpoint)
	fmt.Fprintf(stderr, "%s: %s\n", programName, tokenAdvice(token, generated))
	return serveUntilInterrupted(listener, &mcp.Gateway{Server: server, Token: token})
}

func replacedNoteWhen(replaced func() bool) func() string {
	return func() string {
		if replaced() {
			return replacedNote
		}
		return ""
	}
}

func mcpCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseServing(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	if err := parsed.connect(); err != nil {
		return complain(stderr, err)
	}
	parsed.settings.Log = stderr
	desk, err := agent.Open(parsed.settings)
	if err != nil {
		return complain(stderr, err)
	}
	defer desk.Close()

	instructions := agent.Instructions
	if notice := versioncheck.OwnNotice(currentVersion()); notice != "" {
		fmt.Fprintf(stderr, "%s: %s\n", programName, notice)
		instructions += fmt.Sprintf(olderInstructions, notice)
	}
	server := &mcp.Server{
		Name:         programName,
		Version:      currentVersion(),
		Instructions: instructions,
		Tools:        desk.Tools(),
		Log:          stderr,
		Note:         replacedNoteWhen(versioncheck.WatchExecutable()),
	}
	if parsed.listen != 0 {
		err = serveHTTP(server, parsed.listen, stderr)
	} else {
		fmt.Fprintf(stderr, "%s: serving the workspace %s over MCP on stdin and stdout\n", programName, parsed.settings.Root)
		err = server.Serve(context.Background(), os.Stdin, stdout)
	}
	if err != nil {
		fmt.Fprintf(stderr, "%s: %s\n", programName, err)
		return exitFailed
	}
	return exitPassed
}
