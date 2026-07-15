import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';

type TxClient = Prisma.TransactionClient | PrismaClient;

export async function validateTransition(
  workflowId: string,
  fromStatusId: string,
  toStatusId: string
): Promise<void> {
  if (fromStatusId === toStatusId) return;

  const transition = await prisma.workflowTransition.findUnique({
    where: {
      workflowId_fromStatusId_toStatusId: {
        workflowId,
        fromStatusId,
        toStatusId,
      },
    },
  });

  if (!transition) {
    throw new AppError(400, 'INVALID_TRANSITION', 'This status transition is not allowed');
  }
}

export async function createDefaultWorkflow(projectId: string, client: TxClient = prisma) {
  const workflow = await client.workflow.create({
    data: {
      projectId,
      name: 'Default Workflow',
      isDefault: true,
      statuses: {
        create: [
          { name: 'To Do', order: 0, isInitial: true },
          { name: 'In Progress', order: 1 },
          { name: 'Done', order: 2 },
        ],
      },
    },
    include: { statuses: { orderBy: { order: 'asc' } } },
  });

  const [todo, inProgress, done] = workflow.statuses;

  await client.workflowTransition.createMany({
    data: [
      { workflowId: workflow.id, fromStatusId: todo.id, toStatusId: inProgress.id, name: 'Start Progress' },
      { workflowId: workflow.id, fromStatusId: inProgress.id, toStatusId: done.id, name: 'Complete' },
      { workflowId: workflow.id, fromStatusId: inProgress.id, toStatusId: todo.id, name: 'Stop Progress' },
      { workflowId: workflow.id, fromStatusId: done.id, toStatusId: inProgress.id, name: 'Reopen' },
      { workflowId: workflow.id, fromStatusId: todo.id, toStatusId: done.id, name: 'Quick Complete' },
    ],
  });

  return workflow;
}
