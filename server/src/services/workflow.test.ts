import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validateTransition } from './workflow.js';
import { AppError } from '../lib/errors.js';

vi.mock('../lib/prisma.js', () => ({
  prisma: {
    workflowTransition: {
      findUnique: vi.fn(),
    },
  },
}));

import { prisma } from '../lib/prisma.js';

describe('validateTransition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows same-status transitions without DB lookup', async () => {
    await expect(validateTransition('wf1', 'status1', 'status1')).resolves.toBeUndefined();
    expect(prisma.workflowTransition.findUnique).not.toHaveBeenCalled();
  });

  it('throws when transition does not exist', async () => {
    vi.mocked(prisma.workflowTransition.findUnique).mockResolvedValue(null);

    await expect(validateTransition('wf1', 'from', 'to')).rejects.toThrow(AppError);
    await expect(validateTransition('wf1', 'from', 'to')).rejects.toMatchObject({
      code: 'INVALID_TRANSITION',
    });
  });

  it('allows valid transitions', async () => {
    vi.mocked(prisma.workflowTransition.findUnique).mockResolvedValue({
      id: 't1',
      workflowId: 'wf1',
      fromStatusId: 'from',
      toStatusId: 'to',
      name: 'Move',
      createdAt: new Date(),
    });

    await expect(validateTransition('wf1', 'from', 'to')).resolves.toBeUndefined();
  });
});
