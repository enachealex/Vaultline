import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import {
  verifyPassword,
  hashPassword,
  signToken,
  requireAuth,
  AuthRequest,
} from '../lib/auth.js';
import { acceptInvitation, validateInvitation } from '../services/invitation.js';
import { changePasswordSchema, updateProfileSchema } from '../services/profile.js';

const router = Router();

const userSelect = {
  id: true,
  email: true,
  name: true,
  avatarUrl: true,
  isSystemAdmin: true,
} as const;

const loginSchema = z.object({
  email: z.string().trim().email().transform((email) => email.toLowerCase()),
  password: z.string().max(128),
});

const inviteTokenSchema = z.object({
  token: z.string().min(32).max(512),
});

const acceptInviteSchema = inviteTokenSchema.extend({
  password: z.string().min(12).max(128),
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (
      !user ||
      !user.isActive ||
      !user.passwordHash ||
      !(await verifyPassword(body.password, user.passwordHash))
    ) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const token = signToken({ userId: user.id, email: user.email });
    res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        isSystemAdmin: user.isSystemAdmin,
      },
      token,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const body = updateProfileSchema.parse(req.body);
    const userId = req.user!.userId;

    if (body.email) {
      const existing = await prisma.user.findUnique({
        where: { email: body.email },
        select: { id: true },
      });
      if (existing && existing.id !== userId) {
        throw new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists');
      }
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
      },
      select: userSelect,
    });

    const response: { user: typeof user; token?: string } = { user };
    if (body.email !== undefined) {
      response.token = signToken({ userId: user.id, email: user.email });
    }

    res.json(response);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      next(new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists'));
      return;
    }
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const body = changePasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: { id: true, passwordHash: true },
    });

    if (!user?.passwordHash) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (!(await verifyPassword(body.currentPassword, user.passwordHash))) {
      throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect');
    }

    if (body.currentPassword === body.newPassword) {
      throw new AppError(400, 'SAME_PASSWORD', 'New password must be different from the current password');
    }

    const passwordHash = await hashPassword(body.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
});

router.post('/validate-invite', async (req, res, next) => {
  try {
    const body = inviteTokenSchema.parse(req.body);
    const invitation = await validateInvitation(body.token);
    res.set('Cache-Control', 'no-store');
    res.json({ invitation });
  } catch (err) {
    next(err);
  }
});

router.post('/accept-invite', async (req, res, next) => {
  try {
    const body = acceptInviteSchema.parse(req.body);
    await acceptInvitation(body.token, body.password);
    res.set('Cache-Control', 'no-store');
    res.json({ message: 'Password set successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: userSelect,
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
