import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppError } from '../lib/errors.js';

vi.mock('../lib/prisma.js', () => ({
  prisma: {
    issue: { findUnique: vi.fn() },
    comment: {
      findFirst: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    commentReaction: {
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    commentRead: { upsert: vi.fn() },
    user: { findUnique: vi.fn() },
    projectMember: { findUnique: vi.fn() },
  },
}));

vi.mock('./project.js', () => ({
  ensureProjectAccess: vi.fn(),
}));

import { prisma } from '../lib/prisma.js';
import { ensureProjectAccess } from './project.js';
import {
  serializeComment,
  toggleCommentReaction,
  updateComment,
  markCommentRead,
  deleteComment,
} from './comment.js';

const baseComment = {
  id: 'c1',
  issueId: 'i1',
  userId: 'author1',
  body: 'Hello',
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  user: {
    id: 'author1',
    name: 'Author',
    email: 'a@test.com',
    avatarUrl: null,
    isSystemAdmin: false,
  },
  reactions: [
    {
      id: 'r1',
      emoji: '👍',
      userId: 'u2',
      user: { id: 'u2', name: 'Bob' },
    },
    {
      id: 'r2',
      emoji: '👍',
      userId: 'u1',
      user: { id: 'u1', name: 'Alice' },
    },
  ],
  reads: [
    {
      id: 'read1',
      userId: 'u2',
      readAt: new Date('2026-01-02'),
      user: { id: 'u2', name: 'Bob' },
    },
  ],
};

describe('serializeComment', () => {
  it('groups reactions and marks current user reaction', () => {
    const result = serializeComment(baseComment, 'u1');
    expect(result.reactions).toEqual([
      {
        emoji: '👍',
        count: 2,
        reacted: true,
        users: [
          { id: 'u2', name: 'Bob' },
          { id: 'u1', name: 'Alice' },
        ],
      },
    ]);
    expect(result.reads).toEqual({
      count: 1,
      users: [{ id: 'u2', name: 'Bob' }],
    });
  });
});

describe('comment mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ensureProjectAccess).mockResolvedValue({
      id: 'm1',
      projectId: 'p1',
      userId: 'u1',
      role: 'member',
      createdAt: new Date(),
    } as Awaited<ReturnType<typeof ensureProjectAccess>>);
    vi.mocked(prisma.issue.findUnique).mockResolvedValue({
      id: 'i1',
      projectId: 'p1',
    } as Awaited<ReturnType<typeof prisma.issue.findUnique>>);
    vi.mocked(prisma.comment.findFirst).mockResolvedValue(baseComment as never);
  });

  it('allows author to update comment', async () => {
    const updated = { ...baseComment, body: 'Updated' };
    vi.mocked(prisma.comment.update).mockResolvedValue(updated as never);

    const result = await updateComment('DEMO-1', 'c1', 'author1', 'Updated');
    expect(result.body).toBe('Updated');
    expect(prisma.comment.update).toHaveBeenCalled();
  });

  it('rejects non-author non-admin update', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ isSystemAdmin: false } as never);

    await expect(updateComment('DEMO-1', 'c1', 'other', 'Nope')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('allows system admin to delete comment', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ isSystemAdmin: true } as never);
    vi.mocked(prisma.comment.delete).mockResolvedValue(baseComment as never);

    await deleteComment('DEMO-1', 'c1', 'admin1');
    expect(prisma.comment.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
  });

  it('toggles reaction on and off', async () => {
    vi.mocked(prisma.commentReaction.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.commentReaction.create).mockResolvedValue({} as never);
    vi.mocked(prisma.comment.findUniqueOrThrow).mockResolvedValue(baseComment as never);

    await toggleCommentReaction('DEMO-1', 'c1', 'u1', '👍');
    expect(prisma.commentReaction.create).toHaveBeenCalled();

    vi.mocked(prisma.commentReaction.findUnique).mockResolvedValue({ id: 'r-existing' } as never);
    vi.mocked(prisma.commentReaction.delete).mockResolvedValue({} as never);

    await toggleCommentReaction('DEMO-1', 'c1', 'u1', '👍');
    expect(prisma.commentReaction.delete).toHaveBeenCalledWith({ where: { id: 'r-existing' } });
  });

  it('rejects unsupported emoji', async () => {
    await expect(toggleCommentReaction('DEMO-1', 'c1', 'u1', '🚀')).rejects.toBeInstanceOf(AppError);
  });

  it('marks comment as read idempotently', async () => {
    vi.mocked(prisma.commentRead.upsert).mockResolvedValue({} as never);
    vi.mocked(prisma.comment.findUniqueOrThrow).mockResolvedValue(baseComment as never);

    const result = await markCommentRead('DEMO-1', 'c1', 'u1');
    expect(prisma.commentRead.upsert).toHaveBeenCalled();
    expect(result.reads.count).toBe(1);
  });
});
