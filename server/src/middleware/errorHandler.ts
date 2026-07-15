import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, formatError } from '../lib/errors.js';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: err.flatten(),
    });
    return;
  }

  const formatted = formatError(err);
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  res.status(statusCode).json(formatted);
}
