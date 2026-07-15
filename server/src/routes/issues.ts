import { Router } from 'express';
import { z } from 'zod';
import { Priority } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { AuthRequest } from '../lib/auth.js';
import { ensureProjectAccess } from '../services/project.js';
import { createIssue, updateIssue, issueInclude } from '../services/issue.js';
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

    res.json({ issues });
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
    res.status(201).json({ issue });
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
    res.json({ issue });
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
    res.json({ issue: updated });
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
      include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
    });

    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
});

export { projectRouter as projectIssuesRouter, issueRouter };
