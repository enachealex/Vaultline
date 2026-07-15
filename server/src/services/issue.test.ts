import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError } from '../lib/errors.js';

vi.mock('../lib/prisma.js', () => ({
  prisma: {
    issueType: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('./project.js', () => ({
  ensureProjectAccess: vi.fn(),
}));

vi.mock('./workflow.js', () => ({
  validateTransition: vi.fn(),
}));

import { prisma } from '../lib/prisma.js';
import { createIssue } from './issue.js';

describe('createIssue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws when issue type is not found', async () => {
    vi.mocked(prisma.issueType.findFirst).mockResolvedValue(null);

    await expect(
      createIssue('proj1', 'user1', { summary: 'Test', issueTypeId: 'type1' })
    ).rejects.toMatchObject({ code: 'ISSUE_TYPE_NOT_FOUND' });
  });

  it('creates issue with incremented key in transaction', async () => {
    vi.mocked(prisma.issueType.findFirst).mockResolvedValue({
      id: 'type1',
      projectId: 'proj1',
      workflowId: 'wf1',
      name: 'Task',
      icon: 'task',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      workflow: {
        id: 'wf1',
        projectId: 'proj1',
        name: 'Default',
        isDefault: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        statuses: [
          { id: 's1', workflowId: 'wf1', name: 'To Do', order: 0, isInitial: true, createdAt: new Date() },
        ],
      },
    } as Awaited<ReturnType<typeof prisma.issueType.findFirst>>);

    const mockIssue = { id: 'i1', key: 'DEMO-1', summary: 'Test' };
    vi.mocked(prisma.$transaction).mockImplementation(async (fn) => {
      const tx = {
        project: {
          update: vi.fn().mockResolvedValue({ id: 'proj1', key: 'DEMO', issueCounter: 1 }),
        },
        issue: {
          create: vi.fn().mockResolvedValue(mockIssue),
        },
      };
      return fn(tx as never);
    });

    const result = await createIssue('proj1', 'user1', { summary: 'Test', issueTypeId: 'type1' });
    expect(result).toEqual(mockIssue);
  });
});
