package gitutil

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/kunalgoesbyken/gostman/childproc"
)

const (
	localTimeout    = 30 * time.Second
	networkTimeout  = 3 * time.Minute
	outputLimit     = 8 << 20
	configFlag      = "-c"
	installHint     = "Git was not found on this computer. Install it from https://git-scm.com/downloads and restart Gostman."
	credentialsHint = "Git could not authenticate. Gostman never asks for passwords: sign in through your git credential helper or add your SSH key to the ssh-agent, then try again."
)

var (
	ErrNotInstalled = errors.New(installHint)
	ErrRestricted   = errors.New("this folder is not trusted yet, so Git can only be read. Trust the folder to change anything")
	ErrUnchecked    = errors.New("this folder is not trusted yet and Git could not check its settings, so Git was not run. Trust the folder to use Git here")
	ErrNoIdentity   = errors.New("Git does not know who you are. Set user.name and user.email (git config --global user.name \"Your Name\", git config --global user.email you@example.com), then commit again")
	userinfo        = regexp.MustCompile(`(?i)([a-z][a-z0-9+.-]*://)[^/@\s]+@`)
	authFailures    = []string{
		"authentication failed",
		"could not read username",
		"could not read password",
		"terminal prompts disabled",
		"permission denied (publickey",
		"host key verification failed",
		"invalid username or password",
		"the requested url returned error: 401",
		"the requested url returned error: 403",
	}
)

type Repo struct {
	Dir        string
	Scope      string
	Restricted bool
	index      string
	settings   *settingsCache
}

type Error struct {
	Message string
}

func (e *Error) Error() string { return e.Message }

func Installed() bool {
	_, err := exec.LookPath("git")
	return err == nil
}

func Redact(text string) string {
	return userinfo.ReplaceAllString(text, "${1}")
}

func environment(restricted bool) []string {
	protocols := "file:git:http:https:ssh"
	if restricted {
		protocols = ""
	}
	return append(os.Environ(),
		"GIT_TERMINAL_PROMPT=0",
		"GIT_OPTIONAL_LOCKS=0",
		"GIT_EDITOR=true",
		"GIT_PAGER=cat",
		"GCM_INTERACTIVE=never",
		"GIT_ALLOW_PROTOCOL="+protocols,
		"LC_ALL=C",
		"LANGUAGE=C",
	)
}

func describeFailure(stderr, stdout string, runErr error) error {
	text := strings.TrimSpace(Redact(stderr))
	if text == "" {
		text = strings.TrimSpace(Redact(stdout))
	}
	if text == "" {
		text = runErr.Error()
	}
	lower := strings.ToLower(text)
	for _, marker := range authFailures {
		if strings.Contains(lower, marker) {
			return &Error{Message: credentialsHint + "\n\n" + text}
		}
	}
	return &Error{Message: text}
}

func (r Repo) hardened(literal bool, args []string) ([]string, error) {
	prefix := []string{"--no-pager", configFlag, "core.quotepath=off", configFlag, "core.fsmonitor=false", configFlag, "protocol.ext.allow=never", configFlag, "protocol.fd.allow=never"}
	if literal {
		prefix = append([]string{"--literal-pathspecs"}, prefix...)
	}
	if !r.Restricted {
		return append(prefix, args...), nil
	}
	settings, err := r.restrictedSettings()
	if err != nil {
		return nil, err
	}
	return append(append(prefix, settings...), restrictedArgs(args)...), nil
}

func subcommand(args []string) string {
	for index := 0; index < len(args); index++ {
		switch {
		case args[index] == configFlag:
			index++
		case !strings.HasPrefix(args[index], "-"):
			return args[index]
		}
	}
	return ""
}

func (r Repo) command(ctx context.Context, args []string) *exec.Cmd {
	command := exec.CommandContext(ctx, "git", args...)
	command.Dir = r.Dir
	childproc.NoWindow(command)
	command.Env = environment(r.Restricted)
	if r.index != "" {
		command.Env = append(command.Env, "GIT_INDEX_FILE="+r.index)
	}
	return command
}

func (r Repo) exec(ctx context.Context, timeout time.Duration, stdin []byte, args ...string) (string, error) {
	if !Installed() {
		return "", ErrNotInstalled
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	command := r.command(ctx, args)
	if stdin != nil {
		command.Stdin = bytes.NewReader(stdin)
	}
	stdout, stderr := childproc.Capped(outputLimit), childproc.Capped(outputLimit)
	command.Stdout, command.Stderr = stdout, stderr
	err := command.Run()
	if errors.Is(ctx.Err(), context.DeadlineExceeded) {
		return stdout.String(), &Error{Message: fmt.Sprintf("git %s took longer than %s and was stopped", subcommand(args), timeout)}
	}
	if err != nil {
		return stdout.String(), describeFailure(stderr.String(), stdout.String(), err)
	}
	if stdout.Truncated() {
		return "", &Error{Message: fmt.Sprintf("git %s printed more than %d MiB, which is too much to show", subcommand(args), outputLimit>>20)}
	}
	return stdout.String(), nil
}

func (r Repo) guarded(timeout time.Duration, stdin []byte, literal bool, args ...string) (string, error) {
	hardened, err := r.hardened(literal, args)
	if err != nil {
		return "", err
	}
	return r.exec(context.Background(), timeout, stdin, hardened...)
}

func (r Repo) run(args ...string) (string, error) {
	return r.guarded(localTimeout, nil, true, args...)
}

func (r Repo) runNetwork(args ...string) (string, error) {
	if r.Restricted {
		return "", ErrRestricted
	}
	return r.guarded(networkTimeout, nil, true, args...)
}

func (r Repo) runWrite(args ...string) (string, error) {
	if r.Restricted {
		return "", ErrRestricted
	}
	return r.run(args...)
}

func (r Repo) runWritePlain(args ...string) (string, error) {
	if r.Restricted {
		return "", ErrRestricted
	}
	return r.guarded(localTimeout, nil, false, args...)
}

func (r Repo) runWriteInput(stdin []byte, args ...string) (string, error) {
	if r.Restricted {
		return "", ErrRestricted
	}
	return r.guarded(localTimeout, stdin, true, args...)
}

func Open(dir string, restricted bool) (Repo, error) {
	repo := Repo{Dir: dir, Restricted: restricted, settings: &settingsCache{}}
	out, err := repo.run("rev-parse", "--show-toplevel", "--show-prefix")
	if err != nil {
		return Repo{}, err
	}
	lines := strings.Split(out, "\n")
	if len(lines) < 2 {
		return Repo{}, &Error{Message: "git did not report where the repository starts"}
	}
	repo.Dir = filepath.Clean(strings.TrimSpace(lines[0]))
	repo.Scope = strings.TrimSuffix(strings.TrimRight(lines[1], "\r"), "/")
	return repo, nil
}

func (r Repo) scoped(args ...string) []string {
	if r.Scope == "" {
		return args
	}
	return append(args, "--", r.Scope)
}

func (r Repo) path(file string) (string, error) {
	clean, err := ValidPath(file)
	if err != nil || r.Scope == "" || clean == r.Scope || strings.HasPrefix(clean, r.Scope+"/") {
		return clean, err
	}
	return "", fmt.Errorf("%q is outside the collection folder %s", file, r.Scope)
}

func (r Repo) inScope(file string) string {
	if r.Scope == "" {
		return file
	}
	return strings.TrimPrefix(file, r.Scope+"/")
}

func ValidRef(name string) error {
	if name == "" {
		return errors.New("a name is required")
	}
	if strings.HasPrefix(name, "-") {
		return errors.New("a name cannot start with a dash")
	}
	if len(name) > 200 {
		return errors.New("that name is too long")
	}
	if strings.Contains(name, "..") || strings.Contains(name, "@{") || name == "@" {
		return errors.New("that name has a sequence Git does not allow")
	}
	for _, r := range name {
		if r < 0x21 || r == 0x7f || strings.ContainsRune(`~^:?*[\`, r) {
			return fmt.Errorf("a name cannot contain %q", r)
		}
	}
	for _, part := range strings.Split(name, "/") {
		if part == "" || strings.HasPrefix(part, ".") || strings.HasSuffix(part, ".lock") {
			return errors.New("that name has a part Git does not allow")
		}
	}
	if strings.HasSuffix(name, ".") {
		return errors.New("a name cannot end with a dot")
	}
	return nil
}

func ValidPath(path string) (string, error) {
	if path == "" || strings.ContainsRune(path, 0) {
		return "", errors.New("a file path is required")
	}
	slashed := filepath.ToSlash(path)
	if strings.HasPrefix(slashed, ":") {
		return "", fmt.Errorf("%q is not a valid file path", path)
	}
	if !filepath.IsLocal(filepath.FromSlash(slashed)) {
		return "", fmt.Errorf("%q is not a path inside the folder", path)
	}
	clean := filepath.ToSlash(filepath.Clean(filepath.FromSlash(slashed)))
	for _, segment := range strings.Split(clean, "/") {
		if isGitDirName(segment) {
			return "", errors.New("files inside .git cannot be used")
		}
	}
	return clean, nil
}

var shortGitName = regexp.MustCompile(`^git~[0-9]+$`)

func isGitDirName(segment string) bool {
	normalized := strings.ToLower(strings.TrimRight(segment, ". "))
	return normalized == ".git" || shortGitName.MatchString(normalized) || strings.HasPrefix(normalized, ".git:")
}

var revisionPattern = regexp.MustCompile(`^[0-9a-f]{4,64}$`)

func ValidRevision(rev string) error {
	if !revisionPattern.MatchString(rev) {
		return errors.New("that is not a commit id")
	}
	return nil
}

func ValidURL(url string) error {
	trimmed := strings.TrimSpace(url)
	if trimmed == "" {
		return errors.New("a repository address is required")
	}
	if strings.HasPrefix(trimmed, "-") {
		return errors.New("a repository address cannot start with a dash")
	}
	for _, r := range trimmed {
		if r < 0x21 || r == 0x7f {
			return errors.New("a repository address cannot contain spaces or control characters")
		}
	}
	if strings.Contains(trimmed, "::") {
		return errors.New("that kind of address is not allowed")
	}
	return nil
}
