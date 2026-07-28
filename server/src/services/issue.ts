import { Priority } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { validateTransition } from './workflow.js';
import { ensureProjectAccess } from './project.js';
import { commentInclude } from './comment.js';

export async function createIssue(
  projectId: string,
  userId: string,
  data: {
    summary: string;
    description?: string;
    issueTypeId: string;
    priority?: Priority;
    assigneeId?: string | null;
    statusId?: string;
  }
) {
  await ensureProjectAccess(projectId, userId, 'member');

  const issueType = await prisma.issueType.findFirst({
    where: { id: data.issueTypeId, projectId, isActive: true },
    include: { workflow: { include: { statuses: true } } },
  });

  if (!issueType) {
    throw new AppError(404, 'ISSUE_TYPE_NOT_FOUND', 'Issue type not found');
  }

  const initialStatus =
    issueType.workflow.statuses.find((s) => s.isInitial) ??
    issueType.workflow.statuses.sort((a, b) => a.order - b.order)[0];

  const statusId = data.statusId ?? initialStatus.id;

  if (!issueType.workflow.statuses.some((s) => s.id === statusId)) {
    throw new AppError(400, 'INVALID_STATUS', 'Status does not belong to this workflow');
  }

  return prisma.$transaction(async (tx) => {
    const project = await tx.project.update({
      where: { id: projectId },
      data: { issueCounter: { increment: 1 } },
    });

    return tx.issue.create({
      data: {
        key: `${project.key}-${project.issueCounter}`,
        number: project.issueCounter,
        projectId,
        issueTypeId: data.issueTypeId,
        workflowId: issueType.workflowId,
        statusId,
        summary: data.summary,
        description: data.description ?? '',
        priority: data.priority ?? 'medium',
        reporterId: userId,
        assigneeId: data.assigneeId ?? null,
      },
      include: issueInclude,
    });
  });
}

export async function updateIssue(
  issueId: string,
  userId: string,
  data: {
    summary?: string;
    description?: string;
    priority?: Priority;
    assigneeId?: string | null;
    issueTypeId?: string;
    statusId?: string;
    sprintId?: string | null;
  }
) {
  const issue = await prisma.issue.findUnique({ where: { id: issueId } });
  if (!issue) {
    throw new AppError(404, 'ISSUE_NOT_FOUND', 'Issue not found');
  }

  await ensureProjectAccess(issue.projectId, userId, 'member');

  if (data.statusId && data.statusId !== issue.statusId) {
    await validateTransition(issue.workflowId, issue.statusId, data.statusId);
  }

  if (data.issueTypeId && data.issueTypeId !== issue.issueTypeId) {
    const issueType = await prisma.issueType.findFirst({
      where: { id: data.issueTypeId, projectId: issue.projectId, isActive: true },
    });
    if (!issueType) {
      throw new AppError(404, 'ISSUE_TYPE_NOT_FOUND', 'Issue type not found');
    }
  }

  return prisma.issue.update({
    where: { id: issueId },
    data: {
      summary: data.summary,
      description: data.description,
      priority: data.priority,
      assigneeId: data.assigneeId,
      issueTypeId: data.issueTypeId,
      statusId: data.statusId,
      sprintId: data.sprintId,
    },
    include: issueInclude,
  });
}

export const issueInclude = {
  issueType: true,
  status: true,
  reporter: {
    select: { id: true, name: true, email: true, avatarUrl: true, isSystemAdmin: true },
  },
  assignee: {
    select: { id: true, name: true, email: true, avatarUrl: true, isSystemAdmin: true },
  },
  comments: {
    include: commentInclude,
    orderBy: { createdAt: 'asc' as const },
  },
  sprint: true,
};
