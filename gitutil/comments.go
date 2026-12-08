package gitutil

import (
	"github.com/kunalgoesbyken/gostman/scan"
	"github.com/kunalgoesbyken/gostman/workspace"
)

const commentTextKey = "text"

type commentSide struct {
	record workspace.CommentRecord
	exists bool
}

func readCommentSide(content []byte) (commentSide, bool) {
	if content == nil {
		return commentSide{}, true
	}
	record, err := workspace.ParseCommentRecord(content)
	return commentSide{record: record, exists: true}, err == nil
}

func concealedRecord(record workspace.CommentRecord) workspace.CommentRecord {
	record.Text = scan.ConcealText(record.Text)
	return record
}

func commentView(side commentSide) (string, bool) {
	if !side.exists {
		return "", true
	}
	encoded, err := workspace.EncodeCommentRecord(concealedRecord(side.record))
	return string(encoded), err == nil
}

func examineComment(before, after []byte, withViews bool) *examined {
	old, oldOK := readCommentSide(before)
	next, nextOK := readCommentSide(after)
	if !oldOK || !nextOK || (!old.exists && !next.exists) {
		return nil
	}
	record, status := next.record, StatusChanged
	switch {
	case !old.exists:
		status = StatusAdded
	case !next.exists:
		record, status = old.record, StatusDeleted
	}
	found := &examined{review: &Review{Kind: KindComment, Name: record.Target.Name, Status: status, Event: record.Type, Fields: []FieldNote{}}}
	if status == StatusChanged && old.record.Text != next.record.Text {
		found.review.Fields = append(found.review.Fields, FieldNote{Key: commentTextKey})
	}
	if withViews {
		var beforeOK, afterOK bool
		found.before, beforeOK = commentView(old)
		found.after, afterOK = commentView(next)
		if !beforeOK || !afterOK {
			return nil
		}
	}
	return found
}
