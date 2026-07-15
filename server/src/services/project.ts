import { BoardType, ProjectRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { createDefaultWorkflow } from './workflow.js';

const DEFAULT_ISSUE_TYPES = [
  { name: 'Task', icon: 'task' },
  { name: 'Bug', icon: 'bug' },
  { name: 'Story', icon: 'story' },
];

export async function ensureProjectAccess(
  projectId: string,
  userId: string,
  minRole: ProjectRole = 'viewer'
) {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });

  if (!member) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to this project');
  }

  const roleOrder: Record<ProjectRole, number> = { viewer: 0, member: 1, admin: 2 };
  if (roleOrder[member.role] < roleOrder[minRole]) {
    throw new AppError(403, 'FORBIDDEN', 'Insufficient permissions');
  }

  return member;
}

export async function createProjectWithDefaults(
  userId: string,
  data: { key: string; name: string; description?: string }
) {
  const key = data.key.toUpperCase();

  const existing = await prisma.project.findUnique({ where: { key } });
  if (existing) {
    throw new AppError(409, 'PROJECT_KEY_EXISTS', `Project key "${key}" already exists`);
  }

  return prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        key,
        name: data.name,
        description: data.description,
        members: {
          create: { userId, role: 'admin' },
        },
      },
    });

    const workflow = await createDefaultWorkflow(project.id, tx);

    for (const type of DEFAULT_ISSUE_TYPES) {
      await tx.issueType.create({
        data: {
          projectId: project.id,
          workflowId: workflow.id,
          name: type.name,
          icon: type.icon,
        },
      });
    }

    const statuses = await tx.workflowStatus.findMany({
      where: { workflowId: workflow.id },
      orderBy: { order: 'asc' },
    });

    const board = await tx.board.create({
      data: {
        projectId: project.id,
        name: `${project.name} Board`,
        type: BoardType.kanban,
        columns: {
          create: statuses.map((status) => ({
            statusId: status.id,
            name: status.name,
            order: status.order,
          })),
        },
      },
    });

    return { project, workflow, board };
  });
}
