package gitutil

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/kunalgoesbyken/gostman/atomicfile"
	"github.com/kunalgoesbyken/gostman/scan"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const (
	resolvedFileMode  = 0o644
	logLimit          = "100"
	sideLimit         = 1 << 20
	reviewLimit       = 8 << 20
	stagedOutsideHint = "Git cannot merge while files outside the collection folder are staged: %s. Commit or unstage them in your usual Git tool, then pull again."
)

type Diff struct {
	Text   string  `json:"text"`
	Binary bool    `json:"binary"`
	Before string  `json:"before"`
	After  string  `json:"after"`
	Review *Review `json:"review"`
	Large  bool    `json:"large"`
}

type Commit struct {
	Hash    string   `json:"hash"`
	Short   string   `json:"short"`
	Author  string   `json:"author"`
	Date    string   `json:"date"`
	Subject string   `json:"subject"`
	Parents []string `json:"parents"`
	Refs    []string `json:"refs"`
}

type Branch struct {
	Name     string `json:"name"`
	Current  bool   `json:"current"`
	Remote   bool   `json:"remote"`
	Upstream string `json:"upstream"`
	Short    string `json:"short"`
	Subject  string `json:"subject"`
}

type Stash struct {
	Index   int    `json:"index"`
	Message string `json:"message"`
	Date    string `json:"date"`
}

type Remote struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

type Conflict struct {
	Path      string `json:"path"`
	Ours      string `json:"ours"`
	Theirs    string `json:"theirs"`
	Base      string `json:"base"`
	Working   string `json:"working"`
	OursGone  bool   `json:"oursGone"`
	TheirGone bool   `json:"theirsGone"`

	Compare *Compare `json:"compare"`
}

type Version struct {
	Content string  `json:"content"`
	Diff    string  `json:"diff"`
	Before  string  `json:"before"`
	Review  *Review `json:"review"`
}

type Compare struct {
	Before string `json:"before"`
	After  string `json:"after"`
}

func (r Repo) absolute(file string) (string, error) {
	clean, err := r.path(file)
	if err != nil {
		return "", err
	}
	full := filepath.Join(r.Dir, filepath.FromSlash(clean))
	root, err := filepath.EvalSymlinks(r.Dir)
	if err != nil {
		return "", err
	}
	parent, err := filepath.EvalSymlinks(filepath.Dir(full))
	if err != nil {
		if os.IsNotExist(err) {
			return full, nil
		}
		return "", err
	}
	relative, err := filepath.Rel(root, parent)
	if err != nil || !filepath.IsLocal(relative) && relative != "." {
		return "", fmt.Errorf("%q is outside the folder", file)
	}
	if info, statErr := os.Lstat(full); statErr == nil && info.Mode()&os.ModeSymlink != 0 {
		return "", fmt.Errorf("%q is a link, so it is not read or written", file)
	}
	return full, nil
}

func (r Repo) readWorktree(file string) []byte {
	full, err := r.absolute(file)
	if err != nil {
		return nil
	}
	content, err := os.ReadFile(full)
	if err != nil {
		return nil
	}
	return content
}

func (r Repo) worktreeSize(file string) int64 {
	full, err := r.absolute(file)
	if err != nil {
		return 0
	}
	info, err := os.Stat(full)
	if err != nil {
		return 0
	}
	return info.Size()
}

func addedDiff(file string, content []byte) Diff {
	text := string(content)
	if strings.ContainsRune(text, 0) {
		return Diff{Text: fmt.Sprintf("Binary file %s (new)", file), Binary: true}
	}
	lines := strings.Split(strings.TrimSuffix(text, "\n"), "\n")
	if text == "" {
		lines = nil
	}
	var builder strings.Builder
	fmt.Fprintf(&builder, "diff --git a/%s b/%s\nnew file\n--- /dev/null\n+++ b/%s\n", file, file, file)
	if len(lines) > 0 {
		fmt.Fprintf(&builder, "@@ -0,0 +1,%d @@\n", len(lines))
		for _, line := range lines {
			builder.WriteString("+" + line + "\n")
		}
	}
	return Diff{Text: builder.String()}
}

func (r Repo) reviewed(file string, diff Diff, before, after []byte) Diff {
	if diff.Binary {
		return diff
	}
	if len(before) <= reviewLimit && len(after) <= reviewLimit {
		withViews := len(before) <= sideLimit && len(after) <= sideLimit
		if found := examine(r.inScope(file), before, after, withViews); found != nil {
			return Diff{Review: found.review, Before: found.before, After: found.after, Large: !withViews}
		}
	}
	return Diff{Text: scan.ConcealText(diff.Text)}
}

func (r Repo) Diff(file string, staged, untracked bool) (Diff, error) {
	clean, err := r.path(file)
	if err != nil {
		return Diff{}, err
	}
	if untracked {
		if size := r.worktreeSize(clean); size > outputLimit {
			return Diff{Text: fmt.Sprintf("File too large to preview (%d MB)", size>>20)}, nil
		}
		added := r.readWorktree(clean)
		return r.reviewed(clean, addedDiff(clean, added), nil, added), nil
	}
	args := []string{"diff", "--no-ext-diff", "--no-textconv", "--no-color", "-U4"}
	paths, origin := []string{clean}, clean
	if staged {
		args = append(args, "--cached")
		if origin = r.renamedFrom(clean); origin != clean {
			paths = append(paths, origin)
		}
	}
	out, err := r.run(append(append(args, "--"), paths...)...)
	if err != nil {
		return Diff{}, err
	}
	diff := Diff{Text: out, Binary: strings.Contains(out, "Binary files ")}
	if diff.Binary {
		return diff, nil
	}
	before, after := r.sides(clean, origin, staged)
	return r.reviewed(clean, diff, before, after), nil
}

func sideText(content string) string {
	if len(content) > sideLimit || strings.ContainsRune(content, 0) {
		return ""
	}
	return content
}

func (r Repo) object(spec string) []byte {
	out, err := r.run("show", spec)
	if err != nil {
		return nil
	}
	return []byte(out)
}

func (r Repo) renamedFrom(file string) string {
	changes, err := r.nameStatus("--cached")
	if err != nil {
		return file
	}
	for _, change := range changes {
		if change.Path == file && change.OrigPath != "" {
			return change.OrigPath
		}
	}
	return file
}

func (r Repo) sides(file, origin string, staged bool) ([]byte, []byte) {
	if staged {
		return r.object("HEAD:" + origin), r.object(":" + file)
	}
	return r.object(":" + file), r.readWorktree(file)
}

func (r Repo) validPaths(files []string) ([]string, error) {
	if len(files) == 0 {
		return nil, errors.New("choose at least one file")
	}
	clean := make([]string, len(files))
	for i, file := range files {
		valid, err := r.path(file)
		if err != nil {
			return nil, err
		}
		clean[i] = valid
	}
	return clean, nil
}

func (r Repo) Stage(files []string) error {
	clean, err := r.validPaths(files)
	if err != nil {
		return err
	}
	_, err = r.runWrite(append([]string{"add", "-A", "--"}, clean...)...)
	return err
}

func (r Repo) StageAll() error {
	if r.Restricted {
		return ErrRestricted
	}
	if err := r.refuseUnresolved(); err != nil {
		return err
	}
	_, err := r.runWrite(r.scoped("add", "-A")...)
	return err
}

func (r Repo) Unstage(files []string) error {
	clean, err := r.validPaths(files)
	if err != nil {
		return err
	}
	if !r.HasCommits() {
		_, err = r.runWrite(append([]string{"rm", "--cached", "-r", "-q", "--"}, clean...)...)
		return err
	}
	_, err = r.runWrite(append([]string{"restore", "--staged", "--"}, clean...)...)
	return err
}

func (r Repo) Discard(file string, untracked bool) error {
	clean, err := r.path(file)
	if err != nil {
		return err
	}
	if untracked {
		_, err = r.runWrite("clean", "-f", "-q", "--", clean)
	} else {
		_, err = r.runWrite("restore", "--", clean)
	}
	if err != nil {
		return err
	}
	return r.refuseKept(clean)
}

func (r Repo) refuseKept(path string) error {
	status, err := r.Status()
	if err != nil {
		return nil
	}
	for _, change := range status.Changes {
		if strings.TrimSuffix(change.Path, "/") == path && change.Unstaged() {
			return fmt.Errorf("Git could not discard %q, the change is still there. If it is a submodule or a nested repository, undo or remove its changes in that folder yourself", path)
		}
	}
	return nil
}

func (r Repo) hasIdentity() bool {
	identity := r.Identity()
	return identity.Name != "" && identity.Email != ""
}

func (r Repo) Commit(message string) (string, error) {
	if strings.TrimSpace(message) == "" {
		return "", errors.New("write a commit message first")
	}
	if !r.hasIdentity() {
		return "", ErrNoIdentity
	}
	outside, err := r.stagedOutside()
	if err != nil {
		return "", err
	}
	if len(outside) == 0 || r.merging() {
		return r.runWriteInput([]byte(message), "commit", "-F", "-")
	}
	return r.commitScope(message)
}

func (r Repo) stagedOutside() ([]string, error) {
	if r.Scope == "" {
		return nil, nil
	}
	out, err := r.run("diff", "--cached", "--name-only", "--no-renames", "-z")
	if err != nil {
		return nil, err
	}
	var outside []string
	for _, file := range strings.Split(out, "\x00") {
		if _, err := r.path(file); file != "" && err != nil {
			outside = append(outside, file)
		}
	}
	return outside, nil
}

func (r Repo) commitScope(message string) (string, error) {
	folder, err := os.MkdirTemp("", "gostman-index-")
	if err != nil {
		return "", err
	}
	defer os.RemoveAll(folder)
	staged, err := r.run("ls-files", "--stage", "-z", "--", r.Scope)
	if err != nil {
		return "", err
	}
	scoped := r
	scoped.index = filepath.Join(folder, "index")
	start := []string{"read-tree", "--empty"}
	if r.HasCommits() {
		start = []string{"read-tree", "HEAD"}
	}
	if _, err := scoped.runWrite(start...); err != nil {
		return "", err
	}
	if _, err := scoped.runWrite("rm", "--cached", "-r", "-q", "--ignore-unmatch", "--", r.Scope); err != nil {
		return "", err
	}
	if _, err := scoped.runWriteInput([]byte(staged), "update-index", "-z", "--index-info"); err != nil {
		return "", err
	}
	return scoped.runWriteInput([]byte(message), "commit", "-F", "-")
}

func (r Repo) Fetch() (string, error) {
	return r.runNetwork("fetch", "--all", "--prune")
}

func (r Repo) Pull() (string, error) {
	resumed := r.merging()
	out, err := r.runNetwork("pull", "--no-edit")
	if err != nil && !resumed && r.merging() {
		return out, nil
	}
	if err != nil {
		return out, r.explainStagedOutside(err)
	}
	return out, nil
}

func (r Repo) explainStagedOutside(err error) error {
	outside, listErr := r.stagedOutside()
	if listErr != nil || len(outside) == 0 {
		return err
	}
	return &Error{Message: fmt.Sprintf(stagedOutsideHint, strings.Join(outside, ", ")) + "\n\n" + err.Error()}
}

func (r Repo) firstRemote() (string, error) {
	remotes, err := r.Remotes()
	if err != nil {
		return "", err
	}
	if len(remotes) == 0 {
		return "", errors.New("add a remote first: there is nowhere to push to")
	}
	for _, remote := range remotes {
		if remote.Name == "origin" {
			return "origin", nil
		}
	}
	return remotes[0].Name, nil
}

func (r Repo) Push() (string, error) {
	status, err := r.Status()
	if err != nil {
		return "", err
	}
	if status.Detached {
		return "", errors.New("switch to a branch before pushing")
	}
	if status.Upstream != "" {
		return r.runNetwork("push")
	}
	remote, err := r.firstRemote()
	if err != nil {
		return "", err
	}
	if err := ValidRef(status.Branch); err != nil {
		return "", err
	}
	return r.runNetwork("push", "--set-upstream", remote, status.Branch)
}

func (r Repo) Branches() ([]Branch, error) {
	out, err := r.run("for-each-ref", "--format=%(refname)%1f%(refname:short)%1f%(HEAD)%1f%(upstream:short)%1f%(objectname:short)%1f%(subject)", "refs/heads", "refs/remotes")
	if err != nil {
		return nil, err
	}
	branches := []Branch{}
	for _, line := range strings.Split(out, "\n") {
		fields := strings.Split(line, "\x1f")
		if len(fields) != 6 {
			continue
		}
		isRemote := strings.HasPrefix(fields[0], "refs/remotes/")
		if isRemote && strings.HasSuffix(fields[0], "/HEAD") {
			continue
		}
		branches = append(branches, Branch{Name: fields[1], Current: fields[2] == "*", Remote: isRemote, Upstream: fields[3], Short: fields[4], Subject: fields[5]})
	}
	return branches, nil
}

func (r Repo) CreateBranch(name string) error {
	if err := validNewBranch(name); err != nil {
		return err
	}
	_, err := r.runWrite("switch", "-c", name)
	return err
}

func (r Repo) Switch(name string, remote bool) error {
	if err := ValidRef(name); err != nil {
		return err
	}
	if remote {
		_, err := r.runWrite("switch", "--track", name)
		return err
	}
	_, err := r.runWrite("switch", name)
	return err
}

func (r Repo) DeleteBranch(name string, force bool) error {
	if err := ValidRef(name); err != nil {
		return err
	}
	flag := "-d"
	if force {
		flag = "-D"
	}
	_, err := r.runWrite("branch", flag, "--", name)
	return err
}

func (r Repo) Stashes() ([]Stash, error) {
	out, err := r.run("stash", "list", "--format=%gd%x1f%s%x1f%aI")
	if err != nil {
		return nil, err
	}
	stashes := []Stash{}
	for _, line := range strings.Split(out, "\n") {
		fields := strings.Split(line, "\x1f")
		if len(fields) != 3 {
			continue
		}
		reference := strings.TrimSuffix(strings.TrimPrefix(fields[0], "stash@{"), "}")
		index, convErr := strconv.Atoi(reference)
		if convErr != nil {
			continue
		}
		stashes = append(stashes, Stash{Index: index, Message: fields[1], Date: fields[2]})
	}
	return stashes, nil
}

func (r Repo) stashTop() string {
	out, err := r.run("rev-parse", "--quiet", "--verify", "refs/stash")
	if err != nil {
		return ""
	}
	return strings.TrimSpace(out)
}

func (r Repo) StashSave(message string) error {
	args := []string{"stash", "push", "--include-untracked"}
	if strings.TrimSpace(message) != "" {
		args = append(args, "-m", message)
	}
	if r.Scope != "" {
		args = append(args, "--", ":(literal)"+r.Scope)
	}
	before := r.stashTop()
	if _, err := r.runWritePlain(args...); err != nil {
		return err
	}
	if r.stashTop() == before {
		return errors.New("there are no changes to stash")
	}
	return nil
}

func (r Repo) StashAction(action string, index int) error {
	if action != "apply" && action != "pop" && action != "drop" {
		return errors.New("unknown stash action")
	}
	if index < 0 {
		return errors.New("choose a stash")
	}
	_, err := r.runWritePlain("stash", action, "stash@{"+strconv.Itoa(index)+"}")
	return err
}

func (r Repo) Log(file string) ([]Commit, error) {
	args := []string{"log", "-n", logLimit, "--no-color", "--format=%H%x1f%h%x1f%an%x1f%aI%x1f%s%x1f%P%x1f%D"}
	if file != "" {
		clean, err := r.path(file)
		if err != nil {
			return nil, err
		}
		args = append(args, "--follow", "--", clean)
	} else {
		args = r.scoped(append(args, "--branches", "--remotes", "--tags", "--topo-order", "--parents", "--full-history")...)
	}
	out, err := r.run(args...)
	if err != nil {
		if !r.HasCommits() {
			return []Commit{}, nil
		}
		return nil, err
	}
	commits := []Commit{}
	for _, line := range strings.Split(out, "\n") {
		fields := strings.Split(line, "\x1f")
		if len(fields) == 7 {
			commits = append(commits, Commit{Hash: fields[0], Short: fields[1], Author: fields[2], Date: fields[3], Subject: fields[4], Parents: strings.Fields(fields[5]), Refs: refNames(fields[6])})
		}
	}
	return commits, nil
}

func refNames(decoration string) []string {
	names := []string{}
	for _, part := range strings.Split(decoration, ", ") {
		name := strings.TrimSpace(strings.TrimPrefix(part, "HEAD -> "))
		if name == "" || name == "HEAD" {
			continue
		}
		names = append(names, name)
	}
	return names
}

func (r Repo) Version(hash, file string) (Version, error) {
	if err := ValidRevision(hash); err != nil {
		return Version{}, err
	}
	clean, err := r.path(file)
	if err != nil {
		return Version{}, err
	}
	content := r.object(hash + ":" + clean)
	diff, err := r.run("show", "--no-ext-diff", "--no-textconv", "--no-color", "--format=", hash, "--", clean)
	if err != nil {
		return Version{}, err
	}
	before := r.object(hash + "^:" + clean)
	if len(content) <= sideLimit && len(before) <= sideLimit {
		if found := examine(r.inScope(clean), before, content, true); found != nil {
			return Version{Content: found.after, Before: found.before, Review: found.review}, nil
		}
	}
	return Version{Content: scan.ConcealText(sideText(string(content))), Diff: scan.ConcealText(diff), Before: scan.ConcealText(sideText(string(before)))}, nil
}

func (r Repo) RestoreVersion(hash, file string) error {
	if err := ValidRevision(hash); err != nil {
		return err
	}
	clean, err := r.path(file)
	if err != nil {
		return err
	}
	_, err = r.runWrite("restore", "--source="+hash, "--worktree", "--", clean)
	return err
}

func (r Repo) stage(number, file string) (string, bool) {
	out, err := r.run("show", ":"+number+":"+file)
	return out, err == nil
}

func (r Repo) Conflict(file string) (Conflict, error) {
	clean, err := r.path(file)
	if err != nil {
		return Conflict{}, err
	}
	conflict := Conflict{Path: clean, Working: string(r.readWorktree(clean))}
	var oursFound, theirsFound bool
	conflict.Base, _ = r.stage("1", clean)
	conflict.Ours, oursFound = r.stage("2", clean)
	conflict.Theirs, theirsFound = r.stage("3", clean)
	conflict.OursGone, conflict.TheirGone = !oursFound, !theirsFound
	if len(conflict.Ours) <= sideLimit && len(conflict.Theirs) <= sideLimit {
		if found := examine(r.inScope(clean), present(conflict.Ours, oursFound), present(conflict.Theirs, theirsFound), true); found != nil {
			conflict.Compare = &Compare{Before: found.before, After: found.after}
		}
	}
	return conflict, nil
}

func present(content string, found bool) []byte {
	if !found {
		return nil
	}
	return []byte(content)
}

func (r Repo) Resolve(file, content string) error {
	if r.Restricted {
		return ErrRestricted
	}
	if workspace.HasConflictMarkers(content) {
		return errors.New("the result still contains conflict markers; remove the <<<<<<< and >>>>>>> lines first")
	}
	full, err := r.absolute(file)
	if err != nil {
		return err
	}
	clean, _ := r.path(file)
	if err := atomicfile.Write(full, []byte(content), atomicfile.Options{Mode: resolvedFileMode, Sync: true}); err != nil {
		return err
	}
	_, err = r.runWrite("add", "--", clean)
	return err
}

func (r Repo) AbortMerge() error {
	_, err := r.runWrite("merge", "--abort")
	return err
}

func (r Repo) Init() error {
	_, err := r.runWrite("init")
	return err
}

func Clone(url, parent, name string) (string, error) {
	if err := ValidURL(url); err != nil {
		return "", err
	}
	if name == "" || strings.HasPrefix(name, "-") || strings.ContainsAny(name, `/\:`) || name == "." || name == ".." {
		return "", errors.New("could not work out a folder name from that address")
	}
	destination := filepath.Join(parent, name)
	if _, err := os.Stat(destination); err == nil {
		return "", fmt.Errorf("%s already exists; choose another location", destination)
	}
	_, err := Repo{Dir: parent}.runNetwork("clone", "--", strings.TrimSpace(url), name)
	if err != nil {
		return "", err
	}
	return destination, nil
}

func RepoName(url string) string {
	trimmed := strings.TrimRight(strings.TrimSpace(url), "/")
	trimmed = strings.TrimSuffix(trimmed, ".git")
	cut := strings.LastIndexAny(trimmed, "/:")
	name := trimmed[cut+1:]
	var builder strings.Builder
	for _, r := range name {
		if r > 0x1f && !strings.ContainsRune(`<>:"/\|?*`, r) {
			builder.WriteRune(r)
		}
	}
	return strings.TrimLeft(builder.String(), "-.")
}

func (r Repo) Remotes() ([]Remote, error) {
	out, err := r.run("remote")
	if err != nil {
		return nil, err
	}
	remotes := []Remote{}
	for _, name := range strings.Fields(out) {
		url, urlErr := r.run("remote", "get-url", "--", name)
		if urlErr != nil {
			url = ""
		}
		remotes = append(remotes, Remote{Name: name, URL: Redact(strings.TrimSpace(url))})
	}
	return remotes, nil
}

func (r Repo) AddRemote(name, url string) error {
	if err := ValidRef(name); err != nil {
		return err
	}
	if err := ValidURL(url); err != nil {
		return err
	}
	_, err := r.runWrite("remote", "add", "--", name, strings.TrimSpace(url))
	return err
}

func (r Repo) SetRemoteURL(name, url string) error {
	if err := ValidRef(name); err != nil {
		return err
	}
	if err := ValidURL(url); err != nil {
		return err
	}
	_, err := r.runWrite("remote", "set-url", "--", name, strings.TrimSpace(url))
	return err
}

func (r Repo) remoteURL(name string) (string, error) {
	out, err := r.run("remote", "get-url", "--", name)
	return strings.TrimSpace(out), err
}

func (r Repo) PullRequestURL() (string, error) {
	status, err := r.Status()
	if err != nil {
		return "", err
	}
	if status.Detached || status.Branch == "" {
		return "", errors.New("switch to a branch first")
	}
	remote, err := r.firstRemote()
	if err != nil {
		return "", err
	}
	raw, err := r.remoteURL(remote)
	if err != nil {
		return "", err
	}
	return CompareURL(raw, status.Branch)
}
