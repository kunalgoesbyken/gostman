package workspace

import (
	"strings"

	"github.com/kunalgoesbyken/gostman/datafile"
)

const (
	GitattributesName = ".gitattributes"
	GitignoreName     = ".gitignore"
	gitignoreHeader   = "# Local secrets, save leftovers and run history stay out of Git"
	negationPrefix    = "!"
	unixLineEnding    = "\n"
	windowsLineEnding = "\r\n"
)

var gitignoreRules = []string{".env", ".env.*", "!.env.example", temporaryPattern, AgentDirectory + "/" + RunsFolder + "/", changeJournal, agentVariableLedger, ledgerLock}

const gitattributesHeader = "# Two people whose agents create requests both add ids to this list, so keep the ids from both sides"

var gitattributesRules = []string{agentLedger + " merge=union"}

func WriteGitattributes(root string) (bool, error) {
	return addRules(root, GitattributesName, gitattributesHeader, gitattributesRules)
}

func WriteGitignore(root string) (bool, error) {
	return addRules(root, GitignoreName, gitignoreHeader, gitignoreRules)
}

func addRules(root, name, header string, rules []string) (bool, error) {
	absolute, err := absoluteRoot(root)
	if err != nil {
		return false, err
	}
	storage := disk{root: absolute}
	var existing []byte
	if storage.exists(name) {
		if !storage.isFile(name) {
			return false, nil
		}
		if existing, err = storage.read(name); err != nil {
			return false, err
		}
	}
	missing := missingRules(string(existing), rules)
	if len(missing) == 0 {
		return false, nil
	}
	return true, storage.write(name, []byte(withRules(string(existing), header, missing)))
}

func missingRules(content string, rules []string) []string {
	stated := map[string]bool{}
	for _, line := range strings.Split(content, unixLineEnding) {
		stated[strings.TrimPrefix(strings.TrimRight(strings.TrimPrefix(line, datafile.ByteOrderMark), " \t\r"), negationPrefix)] = true
	}
	var missing []string
	for _, rule := range rules {
		if !stated[strings.TrimPrefix(rule, negationPrefix)] {
			missing = append(missing, rule)
		}
	}
	return missing
}

func withRules(content, header string, rules []string) string {
	lineEnding := unixLineEnding
	if first := strings.Index(content, unixLineEnding); first > 0 && content[first-1] == '\r' {
		lineEnding = windowsLineEnding
	}
	var result strings.Builder
	result.WriteString(content)
	if content != "" {
		if !strings.HasSuffix(content, unixLineEnding) {
			result.WriteString(lineEnding)
		}
		result.WriteString(lineEnding)
	}
	result.WriteString(header + lineEnding)
	for _, rule := range rules {
		result.WriteString(rule + lineEnding)
	}
	return result.String()
}
