package git

import (
	"errors"

	"github.com/kunalgoesbyken/gostman/workspace"
)

type CommentsLoaded struct {
	Supported bool `json:"supported"`
	Ignored   bool `json:"ignored"`
	TextLimit int  `json:"textLimit"`
	workspace.CommentSet
}

type Comments struct {
	git *Git
}

func NewComments(g *Git) *Comments {
	return &Comments{git: g}
}

func (g *Git) commentFolder() (*workspace.Workspace, error) {
	if folder := g.coll.OpenFolder(); folder != nil {
		return folder, nil
	}
	return nil, errors.New(noFolderOpen)
}

func (g *Git) commentsIgnored() bool {
	repo, err := g.currentRepo()
	return err == nil && repo.CommentsIgnored()
}

func (c *Comments) CommentsLoad() (CommentsLoaded, error) {
	folder, err := c.git.commentFolder()
	if err != nil {
		return CommentsLoaded{CommentSet: workspace.CommentSet{Threads: []workspace.CommentThread{}, Problems: []workspace.Problem{}}}, nil
	}
	set, err := folder.Comments()
	if err != nil {
		return CommentsLoaded{}, err
	}
	return CommentsLoaded{Supported: true, Ignored: c.git.commentsIgnored(), TextLimit: workspace.CommentTextLimit, CommentSet: set}, nil
}

func (c *Comments) CommentsAdd(kind string, id string, author workspace.CommentAuthor, text string) (string, error) {
	folder, err := c.git.commentFolder()
	if err != nil {
		return "", err
	}
	return folder.AddComment(kind, id, author, text)
}

func (c *Comments) CommentsReply(thread string, author workspace.CommentAuthor, text string) error {
	folder, err := c.git.commentFolder()
	if err != nil {
		return err
	}
	return folder.ReplyToComment(thread, author, text)
}

func (c *Comments) CommentsResolve(thread string, author workspace.CommentAuthor, resolved bool) error {
	folder, err := c.git.commentFolder()
	if err != nil {
		return err
	}
	return folder.SetCommentResolved(thread, author, resolved)
}

func (c *Comments) CommentsDelete(thread string) error {
	folder, err := c.git.commentFolder()
	if err != nil {
		return err
	}
	return folder.DeleteCommentThread(thread)
}
