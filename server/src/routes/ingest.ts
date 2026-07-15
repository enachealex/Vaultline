import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ApiKeyRequest, requireApiKey } from '../middleware/requireApiKey.js';
import { createIngestIssue, IngestType } from '../services/ingest.js';

const router = Router();

const ingestBodySchema = z.object({
  username: z.string().min(1).max(100),
  email: z.string().email().max(255),
  message: z.string().min(1).max(10000),
  title: z.string().min(1).max(200).optional(),
});

async function handleIngest(type: IngestType, req: ApiKeyRequest, res: Response, next: NextFunction) {
  try {
    const body = ingestBodySchema.parse(req.body);
    const apiClient = req.apiClient!;

    const issue = await createIngestIssue(apiClient.projectId, apiClient.name, type, body);

    res.status(201).json({
      issue: {
        id: issue.id,
        key: issue.key,
        summary: issue.summary,
        description: issue.description,
        priority: issue.priority,
        projectId: issue.projectId,
        issueType: issue.issueType,
        status: issue.status,
        reporter: issue.reporter,
        createdAt: issue.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

router.post('/feedback', requireApiKey, (req, res, next) => handleIngest('feedback', req, res, next));
router.post('/reports', requireApiKey, (req, res, next) => handleIngest('report', req, res, next));

export default router;
