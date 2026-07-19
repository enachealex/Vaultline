/**
 * Upsert external ingest API clients onto an existing project.
 *
 * Safe to run against production. Does not wipe data.
 *
 * Usage (on the Vaultline host):
 *   cd server && npx tsx prisma/ensure-api-clients.ts
 *
 * Optional:
 *   PROJECT_KEY=DEMO npx tsx prisma/ensure-api-clients.ts
 */
import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';
import { API_CLIENTS, DEFAULT_API_PROJECT_KEY } from './apiKeys.js';

async function main() {
  const projectKey = process.env.PROJECT_KEY || DEFAULT_API_PROJECT_KEY;

  const project = await prisma.project.findUnique({ where: { key: projectKey } });
  if (!project) {
    throw new Error(
      `Project with key "${projectKey}" not found. Create it first, or set PROJECT_KEY to an existing project key.`
    );
  }

  for (const client of API_CLIENTS) {
    const row = await prisma.apiClient.upsert({
      where: { apiKey: client.apiKey },
      update: { name: client.name, projectId: project.id, active: true },
      create: {
        name: client.name,
        apiKey: client.apiKey,
        projectId: project.id,
        active: true,
      },
    });
    console.log(`Upserted API client "${row.name}" → project ${project.key} (active=${row.active})`);
    console.log(`  X-API-Key: ${row.apiKey}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
