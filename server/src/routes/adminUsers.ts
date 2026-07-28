import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireSystemAdmin } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { param } from '../lib/params.js';
import {
  buildInvitationUrl,
  generateInvitationToken,
  getInvitationStatus,
  hashInvitationToken,
  INVITATION_TTL_HOURS,
  issueInvitation,
} from '../services/invitation.js';
import { sendWelcomeEmail } from '../services/email.js';

const router = Router();

const createUserSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().transform((email) => email.toLowerCase()),
    projectMembership: z
      .object({
        projectId: z.string().min(1),
        role: z.enum(['admin', 'member', 'viewer']).default('member'),
      })
      .optional(),
  })
  .strict();

interface DeliveryResponse {
  inviteDelivery: {
    status: 'sent' | 'not_configured' | 'failed';
    message: string;
  };
  previewInviteUrl?: string;
}

async function deliverInvitation(input: {
  email: string;
  name: string;
  inviteUrl: string;
  expiresAt: Date;
}): Promise<DeliveryResponse> {
  let status: DeliveryResponse['inviteDelivery']['status'];

  try {
    status = await sendWelcomeEmail({
      to: input.email,
      name: input.name,
      inviteUrl: input.inviteUrl,
      expiresAt: input.expiresAt,
    });
  } catch (error) {
    status = 'failed';
    console.error('Failed to send invitation email:', error instanceof Error ? error.message : error);
  }

  const showPreview = process.env.NODE_ENV !== 'production' && status !== 'sent';
  const messages = {
    sent: 'Welcome email sent.',
    not_configured: showPreview
      ? 'SMTP is not configured. Use the preview link in local development.'
      : 'SMTP is not configured. Configure it, then send a new invitation.',
    failed: 'The invitation was created, but the welcome email could not be sent.',
  } as const;

  return {
    inviteDelivery: { status, message: messages[status] },
    ...(showPreview ? { previewInviteUrl: input.inviteUrl } : {}),
  };
}

router.use(requireSystemAdmin);

router.get('/', async (_req, res, next) => {
  try {
    const [users, projects] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          avatarUrl: true,
          isActive: true,
          isSystemAdmin: true,
          createdAt: true,
          memberships: {
            select: {
              id: true,
              role: true,
              project: {
                select: { id: true, key: true, name: true },
              },
            },
            orderBy: { project: { name: 'asc' } },
          },
          invitations: {
            select: {
              expiresAt: true,
              acceptedAt: true,
              revokedAt: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: [{ name: 'asc' }, { email: 'asc' }],
      }),
      prisma.project.findMany({
        select: { id: true, key: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    const now = new Date();
    res.json({
      users: users.map((user) => {
        const latestInvitation = user.invitations[0];
        const inviteStatus = user.isActive
          ? 'active'
          : latestInvitation
            ? getInvitationStatus(latestInvitation, now)
            : 'not_invited';

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
          isActive: user.isActive,
          isSystemAdmin: user.isSystemAdmin,
          createdAt: user.createdAt,
          memberships: user.memberships,
          inviteStatus,
          inviteExpiresAt: latestInvitation?.expiresAt ?? null,
        };
      }),
      projects,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const body = createUserSchema.parse(req.body);
    if (body.email === 'system@vaultline.com') {
      throw new AppError(409, 'RESERVED_EMAIL', 'This email is reserved for the system account');
    }

    if (body.projectMembership) {
      const project = await prisma.project.findUnique({
        where: { id: body.projectMembership.projectId },
        select: { id: true },
      });
      if (!project) {
        throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project not found');
      }
    }

    const rawToken = generateInvitationToken();
    const expiresAt = new Date(Date.now() + INVITATION_TTL_HOURS * 60 * 60 * 1000);

    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash: null,
        isActive: false,
        isSystemAdmin: false,
        invitations: {
          create: {
            tokenHash: hashInvitationToken(rawToken),
            expiresAt,
          },
        },
        memberships: body.projectMembership
          ? {
              create: {
                projectId: body.projectMembership.projectId,
                role: body.projectMembership.role,
              },
            }
          : undefined,
      },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        isActive: true,
        isSystemAdmin: true,
        createdAt: true,
        memberships: {
          select: {
            id: true,
            role: true,
            project: {
              select: { id: true, key: true, name: true },
            },
          },
        },
      },
    });

    const inviteUrl = buildInvitationUrl(rawToken);
    const delivery = await deliverInvitation({
      email: user.email,
      name: user.name,
      inviteUrl,
      expiresAt,
    });

    res.set('Cache-Control', 'no-store');
    res.status(201).json({
      user: {
        ...user,
        inviteStatus: 'pending',
        inviteExpiresAt: expiresAt,
      },
      ...delivery,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      next(new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists'));
      return;
    }
    next(error);
  }
});

router.post('/:id/invite', async (req, res, next) => {
  try {
    const userId = param(req.params.id);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true },
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    if (user.email === 'system@vaultline.com') {
      throw new AppError(409, 'SERVICE_ACCOUNT', 'Service accounts cannot receive user invitations');
    }

    const issued = await issueInvitation(user.id);
    const delivery = await deliverInvitation({
      email: user.email,
      name: user.name,
      inviteUrl: issued.inviteUrl,
      expiresAt: issued.invitation.expiresAt,
    });

    res.set('Cache-Control', 'no-store');
    res.json({
      invitation: {
        status: 'pending',
        expiresAt: issued.invitation.expiresAt,
      },
      ...delivery,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
