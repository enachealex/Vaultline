import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { hashPassword } from '../lib/auth.js';

export const INVITATION_TTL_HOURS = 72;
const INVITATION_TTL_MS = INVITATION_TTL_HOURS * 60 * 60 * 1000;
const LOCAL_APP_URL = 'http://localhost:5173';
const PRODUCTION_APP_URL = 'https://vaultline.thejumpvault.com';

export interface InvitationState {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}

export type InvitationStatus = 'pending' | 'expired' | 'accepted' | 'revoked';

export function generateInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function buildInvitationUrl(
  token: string,
  environment: NodeJS.ProcessEnv = process.env
): string {
  const defaultAppUrl = environment.NODE_ENV === 'production' ? PRODUCTION_APP_URL : LOCAL_APP_URL;
  const appUrl = (environment.APP_URL || environment.CLIENT_URL || defaultAppUrl).replace(/\/+$/, '');
  return `${appUrl}/accept-invite?token=${encodeURIComponent(token)}`;
}

export function getInvitationStatus(
  invitation: InvitationState,
  now: Date = new Date()
): InvitationStatus {
  if (invitation.acceptedAt) return 'accepted';
  if (invitation.revokedAt) return 'revoked';
  if (invitation.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'pending';
}

export function assertInvitationUsable(
  invitation: InvitationState | null,
  now: Date = new Date()
): asserts invitation is InvitationState {
  if (!invitation || getInvitationStatus(invitation, now) !== 'pending') {
    throw new AppError(400, 'INVALID_INVITATION', 'Invitation is invalid or expired');
  }
}

export async function issueInvitation(userId: string) {
  const rawToken = generateInvitationToken();
  const tokenHash = hashInvitationToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

  const invitation = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    if (user.isActive) {
      throw new AppError(409, 'USER_ALREADY_ACTIVE', 'This user has already activated their account');
    }

    await tx.invitation.updateMany({
      where: { userId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });

    return tx.invitation.create({
      data: { userId, tokenHash, expiresAt },
    });
  });

  return {
    invitation,
    rawToken,
    inviteUrl: buildInvitationUrl(rawToken),
  };
}

export async function validateInvitation(rawToken: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashInvitationToken(rawToken) },
    include: {
      user: {
        select: { name: true, email: true, isActive: true },
      },
    },
  });

  assertInvitationUsable(invitation);
  if (invitation.user.isActive) {
    throw new AppError(400, 'INVALID_INVITATION', 'Invitation is invalid or expired');
  }

  return {
    name: invitation.user.name,
    email: invitation.user.email,
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptInvitation(rawToken: string, password: string) {
  const tokenHash = hashInvitationToken(rawToken);
  const initialInvitation = await prisma.invitation.findUnique({
    where: { tokenHash },
    select: {
      acceptedAt: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        select: { isActive: true },
      },
    },
  });

  assertInvitationUsable(initialInvitation);
  if (initialInvitation.user.isActive) {
    throw new AppError(400, 'INVALID_INVITATION', 'Invitation is invalid or expired');
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        acceptedAt: true,
        revokedAt: true,
        expiresAt: true,
        user: {
          select: { isActive: true },
        },
      },
    });

    assertInvitationUsable(invitation, now);
    if (invitation.user.isActive) {
      throw new AppError(400, 'INVALID_INVITATION', 'Invitation is invalid or expired');
    }

    const claim = await tx.invitation.updateMany({
      where: {
        id: invitation.id,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { acceptedAt: now },
    });

    if (claim.count !== 1) {
      throw new AppError(400, 'INVALID_INVITATION', 'Invitation is invalid or expired');
    }

    const activation = await tx.user.updateMany({
      where: { id: invitation.userId, isActive: false },
      data: {
        passwordHash,
        isActive: true,
      },
    });

    if (activation.count !== 1) {
      throw new AppError(400, 'INVALID_INVITATION', 'Invitation is invalid or expired');
    }

    return tx.user.findUniqueOrThrow({
      where: { id: invitation.userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        isSystemAdmin: true,
      },
    });
  });
}
