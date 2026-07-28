import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { createIssue } from './issue.js';

export const SYSTEM_USER_EMAIL = 'system@vaultline.com';

export type IngestType = 'feedback' | 'report';

export interface IngestPayload {
  username: string;
  email: string;
  message: string;
  title?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncate(value: string, max: number): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

export function buildIngestSummary(appName: string, type: IngestType, payload: IngestPayload): string {
  const label = type === 'feedback' ? 'Feedback' : 'Report';
  const detail = payload.title?.trim() || truncate(payload.message, 80);
  return truncate(`[${appName}] ${label}: ${detail}`, 255);
}

export function buildIngestDescription(payload: IngestPayload): string {
  const username = escapeHtml(payload.username);
  const email = escapeHtml(payload.email);
  const message = escapeHtml(payload.message).replace(/\n/g, '<br>');

  return [
    `<p><strong>Username:</strong> ${username}</p>`,
    `<p><strong>Email:</strong> ${email}</p>`,
    `<p><strong>Message:</strong></p>`,
    `<p>${message}</p>`,
  ].join('');
}

/** Ensures the system bot user exists and is a project member so createIssue can succeed. */
export async function ensureSystemReporter(projectId: string) {
  let user = await prisma.user.findUnique({ where: { email: SYSTEM_USER_EMAIL } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: SYSTEM_USER_EMAIL,
        name: 'System',
        passwordHash: null,
        isActive: false,
        isSystemAdmin: false,
      },
    });
  } else if (user.isActive || user.isSystemAdmin || user.passwordHash) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: null,
        isActive: false,
        isSystemAdmin: false,
      },
    });
  }

  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId, userId: user.id } },
    update: {},
    create: {
      projectId,
      userId: user.id,
      role: 'member',
    },
  });

  return user;
}

export async function createIngestIssue(
  projectId: string,
  appName: string,
  type: IngestType,
  payload: IngestPayload
) {
  const issueTypeName = type === 'feedback' ? 'Task' : 'Bug';

  const issueType = await prisma.issueType.findFirst({
    where: { projectId, name: issueTypeName, isActive: true },
  });

  if (!issueType) {
    throw new AppError(
      400,
      'ISSUE_TYPE_MISSING',
      `Project is missing an active "${issueTypeName}" issue type required for ${type}`
    );
  }

  const reporter = await ensureSystemReporter(projectId);

  return createIssue(projectId, reporter.id, {
    summary: buildIngestSummary(appName, type, payload),
    description: buildIngestDescription(payload),
    issueTypeId: issueType.id,
    priority: type === 'report' ? 'high' : 'medium',
  });
}
