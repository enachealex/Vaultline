import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { AuthRequest } from '../lib/auth.js';
import { ensureProjectAccess } from '../services/project.js';
import { param } from '../lib/params.js';

const router = Router({ mergeParams: true });

const createSchema = z.object({
  name: z.string().min(1).max(50),
  icon: z.string().max(30).default('task'),
  workflowId: z.string().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  icon: z.string().max(30).optional(),
  workflowId: z.string().optional(),
  isActive: z.boolean().optional(),
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId);
    const issueTypes = await prisma.issueType.findMany({
      where: { projectId },
      include: { workflow: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ issueTypes });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId, 'admin');
    const body = createSchema.parse(req.body);

    let workflowId = body.workflowId;
    if (!workflowId) {
      const defaultWorkflow = await prisma.workflow.findFirst({
        where: { projectId, isDefault: true },
      });
      if (!defaultWorkflow) {
        throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Default workflow not found');
      }
      workflowId = defaultWorkflow.id;
    }

    const issueType = await prisma.issueType.create({
      data: {
        projectId,
        workflowId,
        name: body.name,
        icon: body.icon,
      },
      include: { workflow: { select: { id: true, name: true } } },
    });

    res.status(201).json({ issueType });
  } catch (err) {
    next(err);
  }
});

router.patch('/:typeId', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId, 'admin');
    const body = updateSchema.parse(req.body);

    const existing = await prisma.issueType.findFirst({
      where: { id: param(req.params.typeId), projectId },
    });
    if (!existing) {
      throw new AppError(404, 'ISSUE_TYPE_NOT_FOUND', 'Issue type not found');
    }

    const issueType = await prisma.issueType.update({
      where: { id: param(req.params.typeId) },
      data: body,
      include: { workflow: { select: { id: true, name: true } } },
    });

    res.json({ issueType });
  } catch (err) {
    next(err);
  }
});

router.delete('/:typeId', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId, 'admin');

    const existing = await prisma.issueType.findFirst({
      where: { id: param(req.params.typeId), projectId },
      include: { _count: { select: { issues: true } } },
    });
    if (!existing) {
      throw new AppError(404, 'ISSUE_TYPE_NOT_FOUND', 'Issue type not found');
    }

    if (existing._count.issues > 0) {
      const issueType = await prisma.issueType.update({
        where: { id: param(req.params.typeId) },
        data: { isActive: false },
      });
      res.json({ issueType, deactivated: true });
      return;
    }

    await prisma.issueType.delete({ where: { id: param(req.params.typeId) } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
