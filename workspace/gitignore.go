package workspace

const (
	GitattributesName = ".gitattributes"
	GitignoreName     = ".gitignore"
	gitignoreContent  = "# Local secrets, save leftovers and run history stay out of Git\n.env\n.env.*\n!.env.example\n.gostman-*.tmp\n.gostman/runs/\n.gostman/changes.jsonl\n.gostman/agent-variables.json\n.gostman/ledger.lock\n"
)

const gitattributesContent = "# Two people whose agents create requests both add ids to this list, so keep the ids from both sides\n" + agentLedger + " merge=union\n"

func WriteGitattributes(root string) (bool, error) {
	absolute, err := absoluteRoot(root)
	if err != nil {
		return false, err
	}
	storage := disk{root: absolute}
	if storage.exists(GitattributesName) {
		return false, nil
	}
	return true, storage.write(GitattributesName, []byte(gitattributesContent))
}

func WriteGitignore(root string) (bool, error) {
	absolute, err := absoluteRoot(root)
	if err != nil {
		return false, err
	}
	storage := disk{root: absolute}
	if storage.exists(GitignoreName) {
		return false, nil
	}
	return true, storage.write(GitignoreName, []byte(gitignoreContent))
}
