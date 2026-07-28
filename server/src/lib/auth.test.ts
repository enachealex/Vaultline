import type { NextFunction, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from './errors.js';
import { AuthRequest, createSystemAdminMiddleware } from './auth.js';

function requestFor(userId: string): AuthRequest {
  return {
    user: { userId, email: `${userId}@example.com` },
  } as AuthRequest;
}

describe('system administrator authorization', () => {
  it('rejects an authenticated non-admin user', async () => {
    const middleware = createSystemAdminMiddleware(async () => ({ isSystemAdmin: false }));
    const next = vi.fn<NextFunction>();

    await middleware(requestFor('member'), {} as Response, next);

    const error = next.mock.calls[0]?.[0];
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      statusCode: 403,
      code: 'SYSTEM_ADMIN_REQUIRED',
    });
  });

  it('allows a current system administrator', async () => {
    const middleware = createSystemAdminMiddleware(async () => ({ isSystemAdmin: true }));
    const next = vi.fn<NextFunction>();

    await middleware(requestFor('admin'), {} as Response, next);

    expect(next).toHaveBeenCalledWith();
  });
});
