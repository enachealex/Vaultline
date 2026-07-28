import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { AppError } from './errors.js';
import { prisma } from './prisma.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export interface AuthPayload {
  userId: string;
  email: string;
}

export interface AuthRequest extends Request {
  user?: AuthPayload;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, JWT_SECRET) as AuthPayload;
}

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
  }

  try {
    const token = header.slice(7);
    req.user = verifyToken(token);
    next();
  } catch {
    next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired token'));
  }
}

type SystemAdminLookup = (userId: string) => Promise<{ isSystemAdmin: boolean } | null>;

const lookupSystemAdmin: SystemAdminLookup = (userId) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: { isSystemAdmin: true },
  });

export function createSystemAdminMiddleware(lookup: SystemAdminLookup = lookupSystemAdmin) {
  return async (req: AuthRequest, _res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const user = await lookup(req.user.userId);
      if (!user?.isSystemAdmin) {
        throw new AppError(403, 'SYSTEM_ADMIN_REQUIRED', 'System administrator access required');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireSystemAdmin = createSystemAdminMiddleware();
