package workspace

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"path"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"gopkg.in/yaml.v3"
)

const (
	CommentsDirectory = agentDirectory + "/comments"

	TargetRequest     = "request"
	TargetFolder      = "folder"
	TargetEnvironment = "environment"

	RecordComment = "comment"
	RecordReply   = "reply"
	RecordResolve = "resolve"
	RecordReopen  = "reopen"

	CommentTextLimit   = 8000
	CommentAuthorLimit = 80

	commentFileLimit  = 5000
	commentFileBytes  = 64 << 10
	commentIdBytes    = 6
	commentIdStamp    = "20060102T150405.000000Z"
	segmentLimit      = 128
	targetIdLimit     = 512
	targetNameLimit   = 200
	commentTimeLayout = time.RFC3339Nano
)

var recordTypes = []string{RecordComment, RecordReply, RecordResolve, RecordReopen}

type CommentTarget struct {
	Kind string `json:"kind" yaml:"kind"`
	Id   string `json:"id" yaml:"id"`
	Name string `json:"name" yaml:"name"`
}

type CommentAuthor struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

type CommentRecord struct {
	Id     string        `json:"id" yaml:"id"`
	Thread string        `json:"thread" yaml:"thread"`
	Type   string        `json:"type" yaml:"type"`
	Target CommentTarget `json:"target" yaml:"target"`
	Author string        `json:"author" yaml:"author"`
	Email  string        `json:"email,omitempty" yaml:"email,omitempty"`
	At     string        `json:"at" yaml:"at"`
	Text   string        `json:"text,omitempty" yaml:"text,omitempty"`
}

type CommentEntry struct {
	Id     string `json:"id"`
	Author string `json:"author"`
	Email  string `json:"email"`
	At     string `json:"at"`
	Text   string `json:"text"`
}

type CommentThread struct {
	Id         string         `json:"id"`
	Target     CommentTarget  `json:"target"`
	Resolved   bool           `json:"resolved"`
	ResolvedBy string         `json:"resolvedBy"`
	ResolvedAt string         `json:"resolvedAt"`
	Comments   []CommentEntry `json:"comments"`
}

type CommentSet struct {
	Threads   []CommentThread `json:"threads"`
	Problems  []Problem       `json:"problems"`
	Truncated bool            `json:"truncated"`
}

func isPlainSegment(name string) bool {
	if name == "" || len(name) > segmentLimit || isDeviceName(strings.ToLower(name)) {
		return false
	}
	for _, r := range name {
		isAllowed := r == '-' || r == '_' || (r >= '0' && r <= '9') || (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z')
		if !isAllowed {
			return false
		}
	}
	return true
}

func isRecordType(kind string) bool {
	for _, known := range recordTypes {
		if kind == known {
			return true
		}
	}
	return false
}

func isTargetKind(kind string) bool {
	return kind == TargetRequest || kind == TargetFolder || kind == TargetEnvironment
}

func (r CommentRecord) validate() error {
	switch {
	case !isRecordType(r.Type):
		return fmt.Errorf("the type %q is not a comment record", r.Type)
	case !isPlainSegment(r.Id) || !isPlainSegment(r.Thread):
		return errors.New("the id and thread must be plain names")
	case r.Type == RecordComment && r.Id != r.Thread:
		return errors.New("the first comment of a thread must have the thread's id")
	case r.Type != RecordComment && r.Id == r.Thread:
		return errors.New("only the first comment of a thread has the thread's id")
	case !isTargetKind(r.Target.Kind) || r.Target.Id == "" || len(r.Target.Id) > targetIdLimit:
		return errors.New("the target is not a request, folder or environment")
	case strings.TrimSpace(r.Author) == "":
		return errors.New("the author is missing")
	case (r.Type == RecordComment || r.Type == RecordReply) && strings.TrimSpace(r.Text) == "":
		return errors.New("the text is empty")
	}
	if _, err := time.Parse(commentTimeLayout, r.At); err != nil {
		return errors.New("the time is not a date and time")
	}
	return nil
}

func ParseCommentRecord(content []byte) (CommentRecord, error) {
	var record CommentRecord
	if err := yaml.Unmarshal(content, &record); err != nil {
		return CommentRecord{}, err
	}
	return record, record.validate()
}

func EncodeCommentRecord(record CommentRecord) ([]byte, error) {
	if err := record.validate(); err != nil {
		return nil, err
	}
	return yaml.Marshal(record)
}

func commentFile(thread, id string) string {
	return path.Join(CommentsDirectory, thread, id+fileExtension)
}

func newRecordId() (string, error) {
	random := make([]byte, commentIdBytes)
	if _, err := rand.Read(random); err != nil {
		return "", err
	}
	return time.Now().UTC().Format(commentIdStamp) + wordSeparator + hex.EncodeToString(random), nil
}

func recordMoment(record CommentRecord) time.Time {
	moment, _ := time.Parse(commentTimeLayout, record.At)
	return moment
}

func recordBefore(first, second CommentRecord) bool {
	if !recordMoment(first).Equal(recordMoment(second)) {
		return recordMoment(first).Before(recordMoment(second))
	}
	return first.Id < second.Id
}

func foldThreads(records []CommentRecord) ([]CommentThread, []Problem) {
	grouped := map[string][]CommentRecord{}
	for _, record := range records {
		grouped[record.Thread] = append(grouped[record.Thread], record)
	}
	var threads []CommentThread
	var problems []Problem
	var firsts []CommentRecord
	for id, group := range grouped {
		sort.Slice(group, func(i, j int) bool {
			if (group[i].Type == RecordComment) != (group[j].Type == RecordComment) {
				return group[i].Type == RecordComment
			}
			return recordBefore(group[i], group[j])
		})
		first := group[0]
		if first.Type != RecordComment {
			problems = append(problems, Problem{Path: path.Join(CommentsDirectory, id), Message: "the thread has no first comment, so its records are ignored"})
			continue
		}
		thread := CommentThread{Id: id, Target: first.Target, Comments: []CommentEntry{}}
		var state *CommentRecord
		for index := range group {
			record := group[index]
			switch record.Type {
			case RecordComment, RecordReply:
				thread.Comments = append(thread.Comments, CommentEntry{Id: record.Id, Author: record.Author, Email: record.Email, At: record.At, Text: record.Text})
			default:
				state = &group[index]
			}
		}
		if state != nil && state.Type == RecordResolve {
			thread.Resolved, thread.ResolvedBy, thread.ResolvedAt = true, state.Author, state.At
		}
		threads = append(threads, thread)
		firsts = append(firsts, first)
	}
	order := make([]int, len(threads))
	for index := range order {
		order[index] = index
	}
	sort.Slice(order, func(i, j int) bool { return recordBefore(firsts[order[i]], firsts[order[j]]) })
	sorted := make([]CommentThread, len(threads))
	for place, index := range order {
		sorted[place] = threads[index]
	}
	sort.Slice(problems, func(i, j int) bool { return problems[i].Path < problems[j].Path })
	return sorted, problems
}

type commentReader struct {
	disk    disk
	records []CommentRecord
	set     CommentSet
	files   int
}

func (c *commentReader) report(relative string, err error) {
	c.set.Problems = append(c.set.Problems, Problem{Path: relative, Message: err.Error()})
}

func (c *commentReader) record(thread, name string) {
	relative := path.Join(CommentsDirectory, thread, name)
	content, err := c.disk.read(relative)
	if err != nil {
		c.report(relative, err)
		return
	}
	if len(content) > commentFileBytes {
		c.report(relative, fmt.Errorf("the file is larger than %d KB", commentFileBytes>>10))
		return
	}
	record, err := ParseCommentRecord(content)
	switch {
	case err != nil:
		c.report(relative, err)
	case record.Thread != thread || record.Id+fileExtension != name:
		c.report(relative, errors.New("the file name and folder do not match the record"))
	default:
		c.records = append(c.records, record)
	}
}

func (c *commentReader) thread(entry fs.DirEntry) {
	relative := path.Join(CommentsDirectory, entry.Name())
	if !entry.IsDir() {
		return
	}
	if !isPlainSegment(entry.Name()) {
		c.report(relative, errors.New("only folders with a plain name hold comments"))
		return
	}
	files, err := c.disk.list(relative)
	if err != nil {
		c.report(relative, err)
		return
	}
	for _, file := range files {
		if !file.Type().IsRegular() || path.Ext(file.Name()) != fileExtension {
			continue
		}
		if c.files >= commentFileLimit {
			c.set.Truncated = true
			return
		}
		c.files++
		c.record(entry.Name(), file.Name())
	}
}

func (w *Workspace) Comments() (CommentSet, error) {
	reader := &commentReader{disk: w.disk, set: CommentSet{Threads: []CommentThread{}, Problems: []Problem{}}}
	entries, err := w.disk.list(CommentsDirectory)
	if errors.Is(err, fs.ErrNotExist) {
		return reader.set, nil
	}
	if err != nil {
		return reader.set, err
	}
	for _, entry := range entries {
		if reader.set.Truncated {
			break
		}
		if !strings.HasPrefix(entry.Name(), hiddenPrefix) {
			reader.thread(entry)
		}
	}
	threads, problems := foldThreads(reader.records)
	reader.set.Threads = append(reader.set.Threads, threads...)
	reader.set.Problems = append(reader.set.Problems, problems...)
	return reader.set, nil
}

func cleanCommentText(text string) (string, error) {
	text = strings.TrimSpace(strings.ReplaceAll(text, "\r\n", "\n"))
	switch {
	case text == "":
		return "", errors.New("write something first")
	case utf8.RuneCountInString(text) > CommentTextLimit:
		return "", fmt.Errorf("a comment can have at most %d characters", CommentTextLimit)
	}
	return text, nil
}

func cleanAuthor(author CommentAuthor) (CommentAuthor, error) {
	author.Name, author.Email = strings.TrimSpace(author.Name), strings.TrimSpace(author.Email)
	if author.Name == "" || utf8.RuneCountInString(author.Name) > CommentAuthorLimit {
		return author, errors.New("an author name is required")
	}
	return author, nil
}

func (w *Workspace) targetName(kind, id string) (string, bool) {
	switch kind {
	case TargetRequest:
		if entry := w.requests[id]; entry != nil {
			return entry.request.Name, true
		}
	case TargetFolder:
		if entry := w.folders[id]; entry != nil {
			return entry.folder.Name, true
		}
	case TargetEnvironment:
		if entry := w.environments[id]; entry != nil {
			return entry.environment.Name, true
		}
	}
	return "", false
}

func (w *Workspace) makeDirectories(relative string) error {
	current := ""
	for _, name := range strings.Split(relative, "/") {
		current = joinPath(current, name)
		if err := w.disk.makeDirectory(current); err != nil {
			return err
		}
	}
	return nil
}

func (w *Workspace) writeRecord(record CommentRecord) error {
	content, err := EncodeCommentRecord(record)
	if err != nil {
		return err
	}
	if err := w.makeDirectories(path.Join(CommentsDirectory, record.Thread)); err != nil {
		return err
	}
	return w.disk.write(commentFile(record.Thread, record.Id), content)
}

func (w *Workspace) newRecord(kind string, target CommentTarget, author CommentAuthor, text string) (CommentRecord, error) {
	author, err := cleanAuthor(author)
	if err != nil {
		return CommentRecord{}, err
	}
	id, err := newRecordId()
	if err != nil {
		return CommentRecord{}, err
	}
	target.Name = truncateRunes(target.Name, targetNameLimit)
	return CommentRecord{Id: id, Thread: id, Type: kind, Target: target, Author: author.Name, Email: author.Email, At: time.Now().UTC().Format(commentTimeLayout), Text: text}, nil
}

func truncateRunes(text string, limit int) string {
	if utf8.RuneCountInString(text) <= limit {
		return text
	}
	return string([]rune(text)[:limit])
}

func (w *Workspace) AddComment(kind, id string, author CommentAuthor, text string) (string, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	text, err := cleanCommentText(text)
	if err != nil {
		return "", err
	}
	name, found := w.targetName(kind, id)
	if !found {
		return "", fmt.Errorf("there is no %s with that id in this folder", kind)
	}
	record, err := w.newRecord(RecordComment, CommentTarget{Kind: kind, Id: id, Name: name}, author, text)
	if err != nil {
		return "", err
	}
	return record.Id, w.writeRecord(record)
}

func (w *Workspace) firstComment(thread string) (CommentRecord, error) {
	if !isPlainSegment(thread) {
		return CommentRecord{}, errors.New("that is not a comment thread")
	}
	content, err := w.disk.read(commentFile(thread, thread))
	if errors.Is(err, fs.ErrNotExist) {
		return CommentRecord{}, errors.New("that comment thread no longer exists")
	}
	if err != nil {
		return CommentRecord{}, err
	}
	return ParseCommentRecord(content)
}

func (w *Workspace) followUp(thread, kind string, author CommentAuthor, text string) error {
	first, err := w.firstComment(thread)
	if err != nil {
		return err
	}
	record, err := w.newRecord(kind, first.Target, author, text)
	if err != nil {
		return err
	}
	record.Thread = thread
	return w.writeRecord(record)
}

func (w *Workspace) ReplyToComment(thread string, author CommentAuthor, text string) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	text, err := cleanCommentText(text)
	if err != nil {
		return err
	}
	return w.followUp(thread, RecordReply, author, text)
}

func (w *Workspace) SetCommentResolved(thread string, author CommentAuthor, resolved bool) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if resolved {
		return w.followUp(thread, RecordResolve, author, "")
	}
	return w.followUp(thread, RecordReopen, author, "")
}

func (w *Workspace) DeleteCommentThread(thread string) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if !isPlainSegment(thread) {
		return errors.New("that is not a comment thread")
	}
	directory := path.Join(CommentsDirectory, thread)
	files, err := w.disk.list(directory)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	for _, file := range files {
		if err := w.disk.remove(path.Join(directory, file.Name())); err != nil {
			return err
		}
	}
	return w.disk.remove(directory)
}

func (w *Workspace) FilePath(kind, id string) (string, bool) {
	w.mu.Lock()
	defer w.mu.Unlock()
	switch kind {
	case TargetRequest:
		if entry := w.requests[id]; entry != nil {
			return entry.path, true
		}
	case TargetFolder:
		if entry := w.folders[id]; entry != nil {
			return joinPath(entry.dir, FolderFileName), true
		}
	case TargetEnvironment:
		if entry := w.environments[id]; entry != nil {
			return entry.path, true
		}
	}
	return "", false
}
