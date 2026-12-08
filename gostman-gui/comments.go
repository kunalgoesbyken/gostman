package main

import (
	"errors"

	"github.com/kunalgoesbyken/gostman/gitutil"
	"github.com/kunalgoesbyken/gostman/workspace"
)

type CommentsLoaded struct {
	Supported bool `json:"supported"`
	Ignored   bool `json:"ignored"`
	TextLimit int  `json:"textLimit"`
	workspace.CommentSet
}

func commentFolder() (*workspace.Workspace, error) {
	if folder := openFolder(); folder != nil {
		return folder, nil
	}
	return nil, errors.New(noFolderOpen)
}

func commentsIgnored() bool {
	repo, err := currentRepo()
	return err == nil && repo.CommentsIgnored()
}

func (a *App) CommentsLoad() (CommentsLoaded, error) {
	folder, err := commentFolder()
	if err != nil {
		return CommentsLoaded{CommentSet: workspace.CommentSet{Threads: []workspace.CommentThread{}, Problems: []workspace.Problem{}}}, nil
	}
	set, err := folder.Comments()
	if err != nil {
		return CommentsLoaded{}, err
	}
	return CommentsLoaded{Supported: true, Ignored: commentsIgnored(), TextLimit: workspace.CommentTextLimit, CommentSet: set}, nil
}

func (a *App) CommentsAdd(kind string, id string, author workspace.CommentAuthor, text string) (string, error) {
	folder, err := commentFolder()
	if err != nil {
		return "", err
	}
	return folder.AddComment(kind, id, author, text)
}

func (a *App) CommentsReply(thread string, author workspace.CommentAuthor, text string) error {
	folder, err := commentFolder()
	if err != nil {
		return err
	}
	return folder.ReplyToComment(thread, author, text)
}

func (a *App) CommentsResolve(thread string, author workspace.CommentAuthor, resolved bool) error {
	folder, err := commentFolder()
	if err != nil {
		return err
	}
	return folder.SetCommentResolved(thread, author, resolved)
}

func (a *App) CommentsDelete(thread string) error {
	folder, err := commentFolder()
	if err != nil {
		return err
	}
	return folder.DeleteCommentThread(thread)
}

func (a *App) GitIdentity() (gitutil.Identity, error) {
	repo, err := currentRepo()
	if err != nil {
		return gitutil.Identity{}, err
	}
	return repo.Identity(), nil
}

func (a *App) GitLastChange(kind string, id string) (gitutil.LastChange, error) {
	folder, err := commentFolder()
	if err != nil {
		return gitutil.LastChange{}, err
	}
	file, found := folder.FilePath(kind, id)
	if !found {
		return gitutil.LastChange{}, errors.New(noSuchFile)
	}
	repo, err := currentRepo()
	if err != nil {
		return gitutil.LastChange{}, err
	}
	return repo.LastChange(file)
}
