import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { ensureProjectAccess } from './project.js';

export const ALLOWED_REACTION_EMOJIS = ['👍', '❤️', '😄', '🎉', '👀'] as const;
export type ReactionEmoji = (typeof ALLOWED_REACTION_EMOJIS)[number];

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  isSystemAdmin: true,
} as const;

const reactionUserSelect = { id: true, name: true } as const;
const readUserSelect = { id: true, name: true } as const;

export const commentInclude = {
  user: { select: userSelect },
  reactions: {
    include: { user: { select: reactionUserSelect } },
    orderBy: { createdAt: 'asc' as const },
  },
  reads: {
    include: { user: { select: readUserSelect } },
    orderBy: { readAt: 'asc' as const },
  },
};

type CommentWithRelations = {
  id: string;
  issueId: string;
  userId: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
    isSystemAdmin: boolean;
  };
  reactions: Array<{
    id: string;
    emoji: string;
    userId: string;
    user: { id: string; name: string };
  }>;
  reads: Array<{
    id: string;
    userId: string;
    readAt: Date;
    user: { id: string; name: string };
  }>;
};

export function serializeComment(comment: CommentWithRelations, currentUserId: string) {
  const reactionMap = new Map<
    string,
    { emoji: string; count: number; reacted: boolean; users: Array<{ id: string; name: string }> }
  >();

  for (const reaction of comment.reactions) {
    const existing = reactionMap.get(reaction.emoji) ?? {
      emoji: reaction.emoji,
      count: 0,
      reacted: false,
      users: [],
    };
    existing.count += 1;
    existing.users.push(reaction.user);
    if (reaction.userId === currentUserId) {
      existing.reacted = true;
    }
    reactionMap.set(reaction.emoji, existing);
  }

  const orderedReactions = ALLOWED_REACTION_EMOJIS.filter((emoji) => reactionMap.has(emoji))
    .map((emoji) => reactionMap.get(emoji)!)
    .concat(
      [...reactionMap.values()].filter(
        (group) => !(ALLOWED_REACTION_EMOJIS as readonly string[]).includes(group.emoji)
      )
    );

  return {
    id: comment.id,
    body: comment.body,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    user: comment.user,
    reactions: orderedReactions,
    reads: {
      count: comment.reads.length,
      users: comment.reads.map((read) => read.user),
    },
  };
}

export function serializeIssueComments<T extends { comments: CommentWithRelations[] }>(
  issue: T,
  currentUserId: string
) {
  return {
    ...issue,
    comments: issue.comments.map((comment) => serializeComment(comment, currentUserId)),
  };
}

async function getIssueCommentContext(issueKey: string, commentId: string, userId: string) {
  const issue = await prisma.issue.findUnique({
    where: { key: issueKey.toUpperCase() },
    select: { id: true, projectId: true },
  });
  if (!issue) {
    throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue not found');
  }

  await ensureProjectAccess(issue.projectId, userId);

  const comment = await prisma.comment.findFirst({
    where: { id: commentId, issueId: issue.id },
    include: commentInclude,
  });
  if (!comment) {
    throw new AppError(404, 'COMMENT_NOT_FOUND', 'Comment not found');
  }

  return { issue, comment };
}

async function assertCanModifyComment(commentUserId: string, userId: string) {
  if (commentUserId === userId) return;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isSystemAdmin: true },
  });
  if (!user?.isSystemAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'You can only modify your own comments');
  }
}

export async function updateComment(
  issueKey: string,
  commentId: string,
  userId: string,
  body: string
) {
  const { comment } = await getIssueCommentContext(issueKey, commentId, userId);
  await assertCanModifyComment(comment.userId, userId);

  const updated = await prisma.comment.update({
    where: { id: comment.id },
    data: { body },
    include: commentInclude,
  });

  return serializeComment(updated, userId);
}

export async function deleteComment(issueKey: string, commentId: string, userId: string) {
  const { comment } = await getIssueCommentContext(issueKey, commentId, userId);
  await assertCanModifyComment(comment.userId, userId);

  await prisma.comment.delete({ where: { id: comment.id } });
}

export async function toggleCommentReaction(
  issueKey: string,
  commentId: string,
  userId: string,
  emoji: string
) {
  if (!(ALLOWED_REACTION_EMOJIS as readonly string[]).includes(emoji)) {
    throw new AppError(400, 'INVALID_EMOJI', 'Unsupported reaction emoji');
  }

  const { comment } = await getIssueCommentContext(issueKey, commentId, userId);

  const existing = await prisma.commentReaction.findUnique({
    where: {
      commentId_userId_emoji: {
        commentId: comment.id,
        userId,
        emoji,
      },
    },
  });

  if (existing) {
    await prisma.commentReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.commentReaction.create({
      data: {
        commentId: comment.id,
        userId,
        emoji,
      },
    });
  }

  const refreshed = await prisma.comment.findUniqueOrThrow({
    where: { id: comment.id },
    include: commentInclude,
  });

  return serializeComment(refreshed, userId);
}

export async function markCommentRead(issueKey: string, commentId: string, userId: string) {
  const { comment } = await getIssueCommentContext(issueKey, commentId, userId);

  await prisma.commentRead.upsert({
    where: {
      commentId_userId: {
        commentId: comment.id,
        userId,
      },
    },
    create: {
      commentId: comment.id,
      userId,
    },
    update: {},
  });

  const refreshed = await prisma.comment.findUniqueOrThrow({
    where: { id: comment.id },
    include: commentInclude,
  });

  return serializeComment(refreshed, userId);
}
