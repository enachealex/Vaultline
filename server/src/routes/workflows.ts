import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { AuthRequest } from '../lib/auth.js';
import { ensureProjectAccess } from '../services/project.js';
import { param } from '../lib/params.js';

const router = Router({ mergeParams: true });

const updateWorkflowSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  statuses: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).max(50),
        order: z.number().int().min(0),
        isInitial: z.boolean().default(false),
      })
    )
    .optional(),
  transitions: z
    .array(
      z.object({
        fromStatusId: z.string(),
        toStatusId: z.string(),
        name: z.string().optional(),
      })
    )
    .optional(),
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId);
    const workflows = await prisma.workflow.findMany({
      where: { projectId },
      include: {
        statuses: { orderBy: { order: 'asc' } },
        transitions: true,
      },
    });
    res.json({ workflows });
  } catch (err) {
    next(err);
  }
});

router.get('/:workflowId', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId);
    const workflow = await prisma.workflow.findFirst({
      where: { id: param(req.params.workflowId), projectId },
      include: {
        statuses: { orderBy: { order: 'asc' } },
        transitions: true,
      },
    });
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }
    res.json({ workflow });
  } catch (err) {
    next(err);
  }
});

router.put('/:workflowId', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId, 'admin');
    const body = updateWorkflowSchema.parse(req.body);

    const workflow = await prisma.workflow.findFirst({
      where: { id: param(req.params.workflowId), projectId },
      include: { statuses: true, transitions: true },
    });
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
    }

    await prisma.$transaction(async (tx) => {
      if (body.name) {
        await tx.workflow.update({
          where: { id: workflow.id },
          data: { name: body.name },
        });
      }

      if (body.statuses) {
        const initialCount = body.statuses.filter((s) => s.isInitial).length;
        if (initialCount !== 1) {
          throw new AppError(400, 'INVALID_WORKFLOW', 'Exactly one status must be marked as initial');
        }

        const existingIds = new Set(workflow.statuses.map((s) => s.id));
        const incomingIds = new Set(body.statuses.filter((s) => s.id).map((s) => s.id!));

        for (const status of workflow.statuses) {
          if (!incomingIds.has(status.id)) {
            const issueCount = await tx.issue.count({ where: { statusId: status.id } });
            if (issueCount > 0) {
              throw new AppError(
                400,
                'STATUS_IN_USE',
                `Cannot remove status "${status.name}" — issues are using it`
              );
            }
            await tx.workflowStatus.delete({ where: { id: status.id } });
          }
        }

        const statusIdMap = new Map<string, string>();

        for (const status of body.statuses) {
          if (status.id && existingIds.has(status.id)) {
            await tx.workflowStatus.update({
              where: { id: status.id },
              data: { name: status.name, order: status.order, isInitial: status.isInitial },
            });
            statusIdMap.set(status.id, status.id);
          } else {
            const created = await tx.workflowStatus.create({
              data: {
                workflowId: workflow.id,
                name: status.name,
                order: status.order,
                isInitial: status.isInitial,
              },
            });
            if (status.id) statusIdMap.set(status.id, created.id);
            statusIdMap.set(created.id, created.id);
          }
        }

        if (body.transitions) {
          await tx.workflowTransition.deleteMany({ where: { workflowId: workflow.id } });
          for (const t of body.transitions) {
            const fromId = statusIdMap.get(t.fromStatusId) ?? t.fromStatusId;
            const toId = statusIdMap.get(t.toStatusId) ?? t.toStatusId;
            await tx.workflowTransition.create({
              data: {
                workflowId: workflow.id,
                fromStatusId: fromId,
                toStatusId: toId,
                name: t.name,
              },
            });
          }
        }
      } else if (body.transitions) {
        await tx.workflowTransition.deleteMany({ where: { workflowId: workflow.id } });
        for (const t of body.transitions) {
          await tx.workflowTransition.create({
            data: {
              workflowId: workflow.id,
              fromStatusId: t.fromStatusId,
              toStatusId: t.toStatusId,
              name: t.name,
            },
          });
        }
      }
    });

    const updated = await prisma.workflow.findUnique({
      where: { id: workflow.id },
      include: {
        statuses: { orderBy: { order: 'asc' } },
        transitions: true,
      },
    });

    res.json({ workflow: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
