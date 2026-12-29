package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/kunalgoesbyken/gostman/skills"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	nestedWorkspace  = "gostman"
	skillDirectory   = ".claude/skills/gostman"
	skillFileName    = "SKILL.md"
	skillFilePerm    = 0o644
	skillFolderPerm  = 0o755
	registrationText = `
Add requests by opening the folder in the Gostman app. Without the app, write
them in a .http or .hurl file (or put curl commands in a file) and import it:
  gostman import <file> --out "%[1]s"
or record the calls of a running API:
  gostman capture --upstream <url> --workspace "%[1]s"

Once it holds requests, run them, or browse and send them in the terminal:
  gostman run "%[1]s"
  gostman tui "%[1]s"

To let a coding agent use the workspace, register the MCP server.

Claude Code:
  claude mcp add gostman -- gostman mcp --workspace "%[1]s"

Other MCP clients (stdio), in the client's server list:
  {
    "mcpServers": {
      "gostman": {
        "command": "gostman",
        "args": ["mcp", "--workspace", %[2]s]
      }
    }
  }

Keep secrets out of the workspace files: pass them with --var-from-env NAME
and reference them in requests as {{NAME}}. The agent gets a secret only for
addresses where one of your own requests sends it.
`
)

type initialization struct {
	folder string
	skill  bool
	ci     string
}

func parseInitialization(arguments []string) (initialization, error) {
	parsed := initialization{folder: currentFolder}
	flags := newFlagSet("init")
	flags.BoolVar(&parsed.skill, "skill", false, "")
	flags.StringVar(&parsed.ci, "ci", "", "")
	var named workspaceFlag
	named.register(flags)
	positional, err := parseInterspersed(flags, arguments)
	if err == nil {
		positional, err = named.join(positional)
	}
	if err == nil {
		err = checkCI(parsed.ci)
	}
	switch {
	case err != nil:
		return parsed, err
	case len(positional) > 1:
		return parsed, errors.New("name at most one folder")
	case len(positional) == 1:
		parsed.folder = positional[0]
	}
	return parsed, nil
}

func createWorkspace(root string, stdout io.Writer) error {
	if _, err := workspace.Create(root, workspace.Collection{SharedOrder: true}); err != nil {
		return err
	}
	fmt.Fprintf(stdout, "Created an empty Gostman workspace in %s.\n", root)
	return nil
}

func addGitignore(root string, stdout io.Writer) error {
	created, err := workspace.WriteGitignore(root)
	if created {
		fmt.Fprintf(stdout, "Added rules to %s so .env files, save leftovers and run history stay out of Git.\n", workspace.GitignoreName)
	}
	if err != nil {
		return err
	}
	created, err = workspace.WriteGitattributes(root)
	if created {
		fmt.Fprintf(stdout, "Added a rule to %s so the list of agent-made requests merges without conflicts.\n", workspace.GitattributesName)
	}
	return err
}

func prepareWorkspace(root string, stdout io.Writer) (string, error) {
	state, err := workspace.Inspect(root)
	if err != nil {
		return "", err
	}
	switch state {
	case workspace.Existing:
		fmt.Fprintf(stdout, "%s is already a Gostman workspace.\n", root)
		return root, addGitignore(root, stdout)
	case workspace.Foreign:
		return nestWorkspace(root, stdout)
	}
	return root, createWorkspace(root, stdout)
}

func nestWorkspace(root string, stdout io.Writer) (string, error) {
	nested := filepath.Join(root, nestedWorkspace)
	state, err := workspace.Inspect(nested)
	if err != nil {
		return "", err
	}
	switch state {
	case workspace.Existing:
		fmt.Fprintf(stdout, "%s is already a Gostman workspace.\n", nested)
		return nested, addGitignore(nested, stdout)
	case workspace.Foreign:
		return "", fmt.Errorf("%s and %s already contain other files; name an empty folder, for example \"gostman init api\"", root, nested)
	}
	fmt.Fprintf(stdout, "%s already holds other files, so the workspace goes in its own folder.\n", root)
	return nested, createWorkspace(nested, stdout)
}

func installSkill(stdout io.Writer) error {
	target, err := filepath.Abs(filepath.Join(filepath.FromSlash(skillDirectory), skillFileName))
	if err != nil {
		return err
	}
	existing, err := os.ReadFile(target)
	switch {
	case err == nil && string(existing) == skills.Gostman:
		fmt.Fprintf(stdout, "The Gostman skill in %s is up to date.\n", target)
		return nil
	case err == nil:
		fmt.Fprintf(stdout, "%s already exists and was left as it is; delete it and run this again to install the current version.\n", target)
		return nil
	case !errors.Is(err, fs.ErrNotExist):
		return err
	}
	if err := os.MkdirAll(filepath.Dir(target), skillFolderPerm); err != nil {
		return err
	}
	if err := os.WriteFile(target, []byte(skills.Gostman), skillFilePerm); err != nil {
		return err
	}
	fmt.Fprintf(stdout, "Installed the Gostman skill for coding agents in %s.\n", target)
	return nil
}

func initCommand(arguments []string, stdout, stderr *os.File) int {
	parsed, err := parseInitialization(arguments)
	if err != nil {
		return misuse(stderr, err.Error())
	}
	absolute, err := filepath.Abs(parsed.folder)
	if err != nil {
		return complain(stderr, err)
	}
	root, err := prepareWorkspace(absolute, stdout)
	if err != nil {
		return complain(stderr, err)
	}
	if parsed.skill {
		if err := installSkill(stdout); err != nil {
			return complain(stderr, err)
		}
	}
	if parsed.ci != "" {
		if err := writeCI(parsed.ci, root, stdout); err != nil {
			return complain(stderr, err)
		}
	}
	quoted, err := json.Marshal(root)
	if err != nil {
		return complain(stderr, err)
	}
	fmt.Fprintf(stdout, registrationText, root, quoted)
	return exitPassed
}
