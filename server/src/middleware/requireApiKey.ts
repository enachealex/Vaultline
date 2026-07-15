import { Request, Response, NextFunction } from 'express';
import { ApiClient, Project } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';

export type ApiClientWithProject = ApiClient & { project: Project };

export interface ApiKeyRequest extends Request {
  apiClient?: ApiClientWithProject;
}

function extractApiKey(req: Request): string | null {
  const headerKey = req.headers['x-api-key'];
  if (typeof headerKey === 'string' && headerKey.trim()) {
    return headerKey.trim();
  }

  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    return token || null;
  }

  return null;
}

export async function requireApiKey(req: ApiKeyRequest, _res: Response, next: NextFunction) {
  try {
    const apiKey = extractApiKey(req);
    if (!apiKey) {
      throw new AppError(401, 'UNAUTHORIZED', 'API key required (X-API-Key or Authorization: Bearer)');
    }

    const apiClient = await prisma.apiClient.findUnique({
      where: { apiKey },
      include: { project: true },
    });

    if (!apiClient || !apiClient.active) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid or inactive API key');
    }

    req.apiClient = apiClient;
    next();
  } catch (err) {
    next(err);
  }
}
