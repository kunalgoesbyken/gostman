import { CommentsAdd, CommentsDelete, CommentsLoad, CommentsReply, CommentsResolve } from '../../../wailsjs/go/git/Comments'

export const desktopComments = {
  load: () => CommentsLoad(),
  add: (kind, id, author, text) => CommentsAdd(kind, id, author, text),
  reply: (thread, author, text) => CommentsReply(thread, author, text),
  resolve: (thread, author, resolved) => CommentsResolve(thread, author, resolved),
  remove: (thread) => CommentsDelete(thread),
}
