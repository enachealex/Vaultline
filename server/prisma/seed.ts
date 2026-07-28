import { BoardType } from '@prisma/client';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/auth.js';
import { createDefaultWorkflow } from '../src/services/workflow.js';

const DEMO_API_KEY = 'dev-api-key-demo';

async function main() {
  const demoPasswordHash = await hashPassword('password123');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'password123';
  const adminPasswordHash = await hashPassword(adminPassword);

  const demo = await prisma.user.upsert({
    where: { email: 'demo@vaultline.com' },
    update: { isActive: true, isSystemAdmin: false },
    create: {
      email: 'demo@vaultline.com',
      name: 'Demo User',
      passwordHash: demoPasswordHash,
      isActive: true,
      isSystemAdmin: false,
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@vaultline.com' },
    update: { isActive: true, isSystemAdmin: true },
    create: {
      email: 'admin@vaultline.com',
      name: 'Admin User',
      passwordHash: adminPasswordHash,
      isActive: true,
      isSystemAdmin: true,
    },
  });

  const system = await prisma.user.upsert({
    where: { email: 'system@vaultline.com' },
    update: { passwordHash: null, isActive: false, isSystemAdmin: false },
    create: {
      email: 'system@vaultline.com',
      name: 'System',
      passwordHash: null,
      isActive: false,
      isSystemAdmin: false,
    },
  });

  let project = await prisma.project.findUnique({ where: { key: 'DEMO' } });

  if (!project) {
    project = await prisma.project.create({
      data: {
        key: 'DEMO',
        name: 'Demo Project',
        description: 'Sample project with seeded issues',
        issueCounter: 0,
        members: {
          create: [
            { userId: demo.id, role: 'admin' },
            { userId: admin.id, role: 'member' },
            { userId: system.id, role: 'member' },
          ],
        },
      },
    });

    const workflow = await createDefaultWorkflow(project.id);
    const statuses = await prisma.workflowStatus.findMany({
      where: { workflowId: workflow.id },
      orderBy: { order: 'asc' },
    });

    const taskType = await prisma.issueType.create({
      data: { projectId: project.id, workflowId: workflow.id, name: 'Task', icon: 'task' },
    });
    await prisma.issueType.create({
      data: { projectId: project.id, workflowId: workflow.id, name: 'Bug', icon: 'bug' },
    });
    await prisma.issueType.create({
      data: { projectId: project.id, workflowId: workflow.id, name: 'Story', icon: 'story' },
    });

    const kanbanBoard = await prisma.board.create({
      data: {
        projectId: project.id,
        name: 'Demo Kanban Board',
        type: BoardType.kanban,
        columns: {
          create: statuses.map((s) => ({
            statusId: s.id,
            name: s.name,
            order: s.order,
          })),
        },
      },
    });

    const scrumBoard = await prisma.board.create({
      data: {
        projectId: project.id,
        name: 'Demo Scrum Board',
        type: BoardType.scrum,
        columns: {
          create: statuses.map((s) => ({
            statusId: s.id,
            name: s.name,
            order: s.order,
          })),
        },
      },
    });

    const sprint = await prisma.sprint.create({
      data: {
        boardId: scrumBoard.id,
        name: 'Sprint 1',
        goal: 'Deliver MVP features',
        isActive: true,
      },
    });

    const summaries = [
      'Set up authentication',
      'Design database schema',
      'Build project dashboard',
      'Implement issue list view',
      'Add Kanban drag and drop',
      'Create workflow editor',
      'Write API documentation',
      'Fix login redirect bug',
      'Add comment threads',
      'Optimize board queries',
      'Implement sprint backlog',
      'Add member invitations',
      'Create seed data script',
      'Style Jira-like UI',
      'Add priority badges',
      'Build issue detail drawer',
      'Validate workflow transitions',
      'Set up Docker PostgreSQL',
      'Configure CI pipeline',
      'Write integration tests',
    ];

    for (let i = 0; i < summaries.length; i++) {
      const statusIndex = i % 3;
      const inSprint = i < 12;
      await prisma.project.update({
        where: { id: project.id },
        data: { issueCounter: { increment: 1 } },
      });
      const updated = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });

      await prisma.issue.create({
        data: {
          key: `${project.key}-${updated.issueCounter}`,
          number: updated.issueCounter,
          projectId: project.id,
          issueTypeId: taskType.id,
          workflowId: workflow.id,
          statusId: statuses[statusIndex].id,
          summary: summaries[i],
          description: `Seeded issue #${updated.issueCounter} for demo purposes.`,
          priority: ['low', 'medium', 'high', 'critical'][i % 4] as 'low' | 'medium' | 'high' | 'critical',
          reporterId: demo.id,
          assigneeId: i % 2 === 0 ? admin.id : demo.id,
          sprintId: inSprint ? sprint.id : null,
        },
      });
    }

    console.log(`Created project ${project.key} with boards: ${kanbanBoard.name}, ${scrumBoard.name}`);
  }

  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: project.id, userId: system.id } },
    update: {},
    create: { projectId: project.id, userId: system.id, role: 'member' },
  });

  await prisma.apiClient.upsert({
    where: { apiKey: DEMO_API_KEY },
    update: { name: 'Vaultline Demo', projectId: project.id, active: true },
    create: {
      name: 'Vaultline Demo',
      apiKey: DEMO_API_KEY,
      projectId: project.id,
      active: true,
    },
  });

  console.log('Seed complete.');
  console.log('Demo login: demo@vaultline.com / password123');
  console.log(
    process.env.SEED_ADMIN_PASSWORD
      ? 'Admin login: admin@vaultline.com / value from SEED_ADMIN_PASSWORD'
      : 'Admin login: admin@vaultline.com / password123'
  );
  console.log(`DEMO API key (X-API-Key): ${DEMO_API_KEY}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
