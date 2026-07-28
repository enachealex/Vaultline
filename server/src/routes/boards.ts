import { Router } from 'express';
import { z } from 'zod';
import { BoardType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { AuthRequest } from '../lib/auth.js';
import { ensureProjectAccess } from '../services/project.js';
import { issueInclude } from '../services/issue.js';
import { serializeIssueComments } from '../services/comment.js';
import { param } from '../lib/params.js';

const projectRouter = Router({ mergeParams: true });
const boardRouter = Router();

const createBoardSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['kanban', 'scrum']).default('kanban'),
});

const updateColumnsSchema = z.object({
  columns: z.array(
    z.object({
      statusId: z.string(),
      name: z.string().min(1).max(50),
      order: z.number().int().min(0),
    })
  ),
});

const createColumnSchema = z.object({
  name: z.string().min(1).max(50),
  order: z.number().int().min(0).optional(),
});

const createSprintSchema = z.object({
  name: z.string().min(1).max(100),
  goal: z.string().max(500).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  isActive: z.boolean().optional(),
});

const moveToSprintSchema = z.object({
  issueIds: z.array(z.string()).min(1),
});

projectRouter.get('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId);
    const boards = await prisma.board.findMany({
      where: { projectId },
      include: { columns: { orderBy: { order: 'asc' } } },
    });
    res.json({ boards });
  } catch (err) {
    next(err);
  }
});

projectRouter.post('/', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId, 'admin');
    const body = createBoardSchema.parse(req.body);

    const workflow = await prisma.workflow.findFirst({
      where: { projectId, isDefault: true },
      include: { statuses: { orderBy: { order: 'asc' } } },
    });
    if (!workflow) {
      throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Default workflow not found');
    }

    const board = await prisma.board.create({
      data: {
        projectId,
        name: body.name,
        type: body.type as BoardType,
        columns: {
          create: workflow.statuses.map((s) => ({
            statusId: s.id,
            name: s.name,
            order: s.order,
          })),
        },
      },
      include: { columns: { orderBy: { order: 'asc' } } },
    });

    res.status(201).json({ board });
  } catch (err) {
    next(err);
  }
});

projectRouter.get('/:boardId', async (req: AuthRequest, res, next) => {
  try {
    const projectId = param(req.params.id);
    await ensureProjectAccess(projectId, req.user!.userId);

    const board = await prisma.board.findFirst({
      where: { id: param(req.params.boardId), projectId },
      include: {
        columns: { orderBy: { order: 'asc' }, include: { status: true } },
        sprints: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!board) {
      throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
    }

    const activeSprint = board.sprints.find((s) => s.isActive);

    const issues = await prisma.issue.findMany({
      where: {
        projectId,
        ...(board.type === 'scrum' && activeSprint ? { sprintId: activeSprint.id } : {}),
      },
      include: issueInclude,
      orderBy: { number: 'asc' },
    });

    const backlogIssues =
      board.type === 'scrum'
        ? await prisma.issue.findMany({
            where: { projectId, sprintId: null },
            include: issueInclude,
            orderBy: { number: 'asc' },
          })
        : [];

    const columns = board.columns.map((col) => ({
      ...col,
      issues: issues
        .filter((i) => i.statusId === col.statusId)
        .map((issue) => serializeIssueComments(issue, req.user!.userId)),
    }));

    res.json({
      board: {
        ...board,
        columns,
        activeSprint,
        backlogIssues: backlogIssues.map((issue) =>
          serializeIssueComments(issue, req.user!.userId)
        ),
      },
    });
  } catch (err) {
    next(err);
  }
});

async function getBoardWithWorkflow(boardId: string) {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: {
      project: true,
      columns: { orderBy: { order: 'asc' } },
    },
  });
  if (!board) {
    throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
  }

  const workflow = await prisma.workflow.findFirst({
    where: { projectId: board.projectId, isDefault: true },
    include: { statuses: { orderBy: { order: 'asc' } } },
  });
  if (!workflow) {
    throw new AppError(404, 'WORKFLOW_NOT_FOUND', 'Default workflow not found');
  }

  return { board, workflow };
}

boardRouter.post('/:boardId/columns', async (req: AuthRequest, res, next) => {
  try {
    const { board, workflow } = await getBoardWithWorkflow(param(req.params.boardId));
    await ensureProjectAccess(board.projectId, req.user!.userId, 'admin');
    const body = createColumnSchema.parse(req.body);

    const insertOrder = body.order ?? board.columns.length;
    const maxStatusOrder = workflow.statuses.reduce((max, s) => Math.max(max, s.order), -1);

    const column = await prisma.$transaction(async (tx) => {
      const status = await tx.workflowStatus.create({
        data: {
          workflowId: workflow.id,
          name: body.name,
          order: maxStatusOrder + 1,
          isInitial: false,
        },
      });

      for (const existing of workflow.statuses) {
        await tx.workflowTransition.create({
          data: {
            workflowId: workflow.id,
            fromStatusId: existing.id,
            toStatusId: status.id,
          },
        });
        await tx.workflowTransition.create({
          data: {
            workflowId: workflow.id,
            fromStatusId: status.id,
            toStatusId: existing.id,
          },
        });
      }

      const boards = await tx.board.findMany({
        where: { projectId: board.projectId },
        include: { columns: { orderBy: { order: 'asc' } } },
      });

      let createdColumn = null;
      for (const projectBoard of boards) {
        const targetOrder =
          projectBoard.id === board.id
            ? insertOrder
            : projectBoard.columns.length;

        await tx.boardColumn.updateMany({
          where: { boardId: projectBoard.id, order: { gte: targetOrder } },
          data: { order: { increment: 1 } },
        });

        const boardColumn = await tx.boardColumn.create({
          data: {
            boardId: projectBoard.id,
            statusId: status.id,
            name: body.name,
            order: targetOrder,
          },
        });

        if (projectBoard.id === board.id) {
          createdColumn = boardColumn;
        }
      }

      return createdColumn!;
    });

    const columns = await prisma.boardColumn.findMany({
      where: { boardId: board.id },
      orderBy: { order: 'asc' },
      include: { status: true },
    });

    res.status(201).json({ column, columns });
  } catch (err) {
    next(err);
  }
});

boardRouter.put('/:boardId/columns', async (req: AuthRequest, res, next) => {
  try {
    const { board, workflow } = await getBoardWithWorkflow(param(req.params.boardId));
    await ensureProjectAccess(board.projectId, req.user!.userId, 'admin');
    const body = updateColumnsSchema.parse(req.body);

    const boardStatusIds = new Set(board.columns.map((c) => c.statusId));
    const workflowStatusIds = new Set(workflow.statuses.map((s) => s.id));

    for (const col of body.columns) {
      if (!boardStatusIds.has(col.statusId)) {
        throw new AppError(400, 'INVALID_COLUMN', 'Column status does not belong to this board');
      }
      if (!workflowStatusIds.has(col.statusId)) {
        throw new AppError(400, 'INVALID_STATUS', 'Status does not belong to project workflow');
      }
    }

    if (body.columns.length !== board.columns.length) {
      throw new AppError(400, 'INVALID_COLUMNS', 'Must include all board columns');
    }

    await prisma.$transaction(async (tx) => {
      for (const col of body.columns) {
        await tx.boardColumn.updateMany({
          where: { boardId: board.id, statusId: col.statusId },
          data: { name: col.name, order: col.order },
        });
        await tx.boardColumn.updateMany({
          where: {
            statusId: col.statusId,
            board: { projectId: board.projectId },
          },
          data: { name: col.name },
        });
        await tx.workflowStatus.update({
          where: { id: col.statusId },
          data: { name: col.name, order: col.order },
        });
      }
    });

    const columns = await prisma.boardColumn.findMany({
      where: { boardId: board.id },
      orderBy: { order: 'asc' },
      include: { status: true },
    });

    res.json({ columns });
  } catch (err) {
    next(err);
  }
});

boardRouter.get('/:boardId/sprints', async (req: AuthRequest, res, next) => {
  try {
    const board = await prisma.board.findUnique({ where: { id: param(req.params.boardId) } });
    if (!board) {
      throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
    }
    await ensureProjectAccess(board.projectId, req.user!.userId);

    const sprints = await prisma.sprint.findMany({
      where: { boardId: board.id },
      include: { _count: { select: { issues: true } } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ sprints });
  } catch (err) {
    next(err);
  }
});

boardRouter.post('/:boardId/sprints', async (req: AuthRequest, res, next) => {
  try {
    const board = await prisma.board.findUnique({ where: { id: param(req.params.boardId) } });
    if (!board) {
      throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
    }
    await ensureProjectAccess(board.projectId, req.user!.userId, 'member');
    const body = createSprintSchema.parse(req.body);

    if (body.isActive) {
      await prisma.sprint.updateMany({
        where: { boardId: board.id, isActive: true },
        data: { isActive: false },
      });
    }

    const sprint = await prisma.sprint.create({
      data: {
        boardId: board.id,
        name: body.name,
        goal: body.goal,
        startDate: body.startDate ? new Date(body.startDate) : null,
        endDate: body.endDate ? new Date(body.endDate) : null,
        isActive: body.isActive ?? false,
      },
    });

    res.status(201).json({ sprint });
  } catch (err) {
    next(err);
  }
});

boardRouter.post('/:boardId/sprints/:sprintId/issues', async (req: AuthRequest, res, next) => {
  try {
    const board = await prisma.board.findUnique({ where: { id: param(req.params.boardId) } });
    if (!board) {
      throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
    }
    await ensureProjectAccess(board.projectId, req.user!.userId, 'member');
    const body = moveToSprintSchema.parse(req.body);

    const sprint = await prisma.sprint.findFirst({
      where: { id: param(req.params.sprintId), boardId: board.id },
    });
    if (!sprint) {
      throw new AppError(404, 'SPRINT_NOT_FOUND', 'Sprint not found');
    }

    await prisma.issue.updateMany({
      where: { id: { in: body.issueIds }, projectId: board.projectId },
      data: { sprintId: sprint.id },
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

boardRouter.delete('/:boardId/sprints/:sprintId/issues', async (req: AuthRequest, res, next) => {
  try {
    const board = await prisma.board.findUnique({ where: { id: param(req.params.boardId) } });
    if (!board) {
      throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
    }
    await ensureProjectAccess(board.projectId, req.user!.userId, 'member');
    const body = moveToSprintSchema.parse(req.body);

    await prisma.issue.updateMany({
      where: { id: { in: body.issueIds }, projectId: board.projectId },
      data: { sprintId: null },
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

boardRouter.patch('/:boardId/sprints/:sprintId', async (req: AuthRequest, res, next) => {
  try {
    const board = await prisma.board.findUnique({ where: { id: param(req.params.boardId) } });
    if (!board) {
      throw new AppError(404, 'BOARD_NOT_FOUND', 'Board not found');
    }
    await ensureProjectAccess(board.projectId, req.user!.userId, 'member');

    if (req.body.isActive) {
      await prisma.sprint.updateMany({
        where: { boardId: board.id, isActive: true },
        data: { isActive: false },
      });
    }

    const sprint = await prisma.sprint.update({
      where: { id: param(req.params.sprintId) },
      data: {
        name: req.body.name,
        goal: req.body.goal,
        isActive: req.body.isActive,
        startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
        endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
      },
    });

    res.json({ sprint });
  } catch (err) {
    next(err);
  }
});

export { projectRouter as projectBoardsRouter, boardRouter };
