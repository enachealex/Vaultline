import { Router } from 'express';
import { z } from 'zod';
import { ProjectRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { AuthRequest } from '../lib/auth.js';
import { createProjectWithDefaults, ensureProjectAccess } from '../services/project.js';
import { param } from '../lib/params.js';

const router = Router();

const createProjectSchema = z.object({
  key: z.string().min(2).max(10).regex(/^[A-Za-z][A-Za-z0-9]*$/),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

const updateProjectSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
});

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.userId;
    const memberships = await prisma.projectMember.findMany({
      where: { userId },
      include: {
        project: {
          include: {
            boards: { take: 1, orderBy: { createdAt: 'asc' } },
            _count: { select: { issues: true } },
          },
        },
      },
      orderBy: { project: { name: 'asc' } },
    });

    res.json({
      projects: memberships.map((m) => ({
        ...m.project,
        role: m.role,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const body = createProjectSchema.parse(req.body);
    const result = await createProjectWithDefaults(req.user!.userId, body);
    res.status(201).json({
      project: result.project,
      board: result.board,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    await ensureProjectAccess(param(req.params.id), req.user!.userId);
    const project = await prisma.project.findUnique({
      where: { id: param(req.params.id) },
      include: {
        boards: true,
        issueTypes: { where: { isActive: true } },
        workflows: {
          include: {
            statuses: { orderBy: { order: 'asc' } },
            transitions: true,
          },
        },
        members: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                avatarUrl: true,
                isSystemAdmin: true,
              },
            },
          },
        },
      },
    });
    if (!project) {
      throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
    }
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    await ensureProjectAccess(param(req.params.id), req.user!.userId, 'admin');
    const body = updateProjectSchema.parse(req.body);
    const project = await prisma.project.update({
      where: { id: param(req.params.id) },
      data: body,
    });
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/members', async (req: AuthRequest, res, next) => {
  try {
    await ensureProjectAccess(param(req.params.id), req.user!.userId, 'admin');
    const body = addMemberSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User with this email not found');
    }

    const member = await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: param(req.params.id), userId: user.id } },
      create: {
        projectId: param(req.params.id),
        userId: user.id,
        role: body.role as ProjectRole,
      },
      update: { role: body.role as ProjectRole },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            isSystemAdmin: true,
          },
        },
      },
    });

    res.status(201).json({ member });
  } catch (err) {
    next(err);
  }
});

export default router;
