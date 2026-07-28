import { Router } from 'express';
import { z } from 'zod';
import { Priority } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { AuthRequest } from '../lib/auth.js';
import { ensureProjectAccess } from '../services/project.js';
import { createIssue, updateIssue, issueInclude } from '../services/issue.js';
import {
  ALLOWED_REACTION_EMOJIS,
  commentInclude,
  deleteComment,
  markCommentRead,
  serializeComment,
  serializeIssueComments,
  toggleCommentReaction,
  updateComment,
} from '../services/comment.js';
import { param } from '../lib/params.js';

const projectRouter = Router({ mergeParams: true });
const issueRouter = Router();

const createIssueSchema = z.object({
  summary: z.string().min(1).max(255),
  description: z.string().max(10000).optional(),
  issueTypeId: z.string(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  assigneeId: z.string().nullable().optional(),
  statusId: z.string().optional(),
});

const updateIssueSchema = z.object({
  summary: z.string().min(1).max(255).optional(),
  description: z.string().max(10000).optional(),
  issueTypeId: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  assigneeId: z.string().nullable().optional(),
  statusId: z.string().optional(),
  sprintId: z.string().nullable().optional(),
});

const commentSchema = z.object({
  body: z.string().min(1).max(5000),
});

const reactionSchema = z.object({
  emoji: z.enum(ALLOWED_REACTION_EMOJIS as unknown as [string, ...string[]]),
});

projectRouter.get('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId);

    const { statusId, assigneeId, issueTypeId, sprintId } = req.query;

    const issues = await prisma.issue.findMany({
      where: {
        projectId,
        ...(statusId ? { statusId: String(statusId) } : {}),
        ...(assigneeId ? { assigneeId: String(assigneeId) } : {}),
        ...(issueTypeId ? { issueTypeId: String(issueTypeId) } : {}),
        ...(sprintId === 'none' ? { sprintId: null } : sprintId ? { sprintId: String(sprintId) } : {}),
      },
      include: issueInclude,
      orderBy: { number: 'desc' },
    });

    res.json({
      issues: issues.map((issue) => serializeIssueComments(issue, req.user!.userId)),
    });
  } catch (err) {
    next(err);
  }
});

projectRouter.post('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    const body = createIssueSchema.parse(req.body);
    const issue = await createIssue(projectId, req.user!.userId, {
      ...body,
      priority: body.priority as Priority | undefined,
    });
    res.status(201).json({ issue: serializeIssueComments(issue, req.user!.userId) });
  } catch (err) {
    next(err);
  }
});

issueRouter.get('/:key', async (req: AuthRequest, res, next) => {
  try {
    const issue = await prisma.issue.findUnique({
      where: { key: param(req.params.key).toUpperCase() },
      include: issueInclude,
    });
    if (!issue) {
      throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue not found');
    }
    await ensureProjectAccess(issue.projectId, req.user!.userId);
    res.json({ issue: serializeIssueComments(issue, req.user!.userId) });
  } catch (err) {
    next(err);
  }
});

issueRouter.patch('/:key', async (req: AuthRequest, res, next) => {
  try {
    const issue = await prisma.issue.findUnique({ where: { key: param(req.params.key).toUpperCase() } });
    if (!issue) {
      throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue not found');
    }
    const body = updateIssueSchema.parse(req.body);
    const updated = await updateIssue(issue.id, req.user!.userId, body);
    res.json({ issue: serializeIssueComments(updated, req.user!.userId) });
  } catch (err) {
    next(err);
  }
});

issueRouter.post('/:key/comments', async (req: AuthRequest, res, next) => {
  try {
    const issue = await prisma.issue.findUnique({ where: { key: param(req.params.key).toUpperCase() } });
    if (!issue) {
      throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue not found');
    }
    await ensureProjectAccess(issue.projectId, req.user!.userId, 'member');
    const body = commentSchema.parse(req.body);

    const comment = await prisma.comment.create({
      data: {
        issueId: issue.id,
        userId: req.user!.userId,
        body: body.body,
      },
      include: commentInclude,
    });

    res.status(201).json({ comment: serializeComment(comment, req.user!.userId) });
  } catch (err) {
    next(err);
  }
});

issueRouter.patch('/:key/comments/:commentId', async (req: AuthRequest, res, next) => {
  try {
    const body = commentSchema.parse(req.body);
    const comment = await updateComment(
      param(req.params.key),
      param(req.params.commentId),
      req.user!.userId,
      body.body
    );
    res.json({ comment });
  } catch (err) {
    next(err);
  }
});

issueRouter.delete('/:key/comments/:commentId', async (req: AuthRequest, res, next) => {
  try {
    await deleteComment(param(req.params.key), param(req.params.commentId), req.user!.userId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

issueRouter.post('/:key/comments/:commentId/reactions', async (req: AuthRequest, res, next) => {
  try {
    const body = reactionSchema.parse(req.body);
    const comment = await toggleCommentReaction(
      param(req.params.key),
      param(req.params.commentId),
      req.user!.userId,
      body.emoji
    );
    res.json({ comment });
  } catch (err) {
    next(err);
  }
});

issueRouter.post('/:key/comments/:commentId/read', async (req: AuthRequest, res, next) => {
  try {
    const comment = await markCommentRead(
      param(req.params.key),
      param(req.params.commentId),
      req.user!.userId
    );
    res.json({ comment });
  } catch (err) {
    next(err);
  }
});

export { projectRouter as projectIssuesRouter, issueRouter };
