import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth } from './lib/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.js';
import ingestRoutes from './routes/ingest.js';
import projectRoutes from './routes/projects.js';
import issueTypeRoutes from './routes/issueTypes.js';
import workflowRoutes from './routes/workflows.js';
import { projectIssuesRouter, issueRouter } from './routes/issues.js';
import { projectBoardsRouter, boardRouter } from './routes/boards.js';
import adminUserRoutes from './routes/adminUsers.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({ origin: CLIENT_URL, credentials: true }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/auth', authRoutes);

// External app ingestion — API key auth only (outside JWT requireAuth)
app.use('/api/v1', ingestRoutes);

app.use('/api', requireAuth);
app.use('/api/projects', projectRoutes);
app.use('/api/projects/:id/issue-types', issueTypeRoutes);
app.use('/api/projects/:id/workflows', workflowRoutes);
app.use('/api/projects/:id/issues', projectIssuesRouter);
app.use('/api/projects/:id/boards', projectBoardsRouter);
app.use('/api/issues', issueRouter);
app.use('/api/boards', boardRouter);
app.use('/api/admin/users', adminUserRoutes);

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

if (process.env.NODE_ENV === 'production' && existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/(?:api|auth|health)(?:\/|$)).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
