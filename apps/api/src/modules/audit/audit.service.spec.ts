import { AuditSource } from '../../generated/prisma/client.js';
import type { AuditRepository } from './audit.repository.js';
import { AuditService } from './audit.service.js';

const CONTEXT = {
  actorId: 'admin-1',
  requestId: 'req-1',
  ipAddress: '127.0.0.1',
};

describe('AuditService', () => {
  it('records before/after without any secret field', async () => {
    const repository = { create: vi.fn() };
    const service = new AuditService(repository as unknown as AuditRepository);

    await service.record(CONTEXT, {
      action: 'agent.password_reset',
      entityType: 'User',
      entityId: 'agent-1',
      before: { email: 'a@example.com', passwordHash: 'x' },
      after: {
        email: 'a@example.com',
        temporaryPassword: 'secret',
        newPassword: 's',
      },
    });

    const [entry] = repository.create.mock.calls[0] as [
      Record<string, unknown>,
    ];
    expect(JSON.stringify(entry)).not.toMatch(
      /secret|passwordHash|temporaryPassword/,
    );
    expect(entry).toMatchObject({
      actorId: 'admin-1',
      requestId: 'req-1',
      action: 'agent.password_reset',
      changes: {
        before: { email: 'a@example.com' },
        after: { email: 'a@example.com' },
      },
    });
  });

  it('records the user as the source unless one is given', async () => {
    const repository = { create: vi.fn() };
    const service = new AuditService(repository as unknown as AuditRepository);
    const entry = {
      action: 'task.created',
      entityType: 'Task',
      entityId: 't1',
    };

    await service.record(CONTEXT, entry);
    await service.record(
      { ...CONTEXT, source: AuditSource.AI_ASSISTANT },
      entry,
    );

    const sources = repository.create.mock.calls.map(
      ([row]) => (row as { source: AuditSource }).source,
    );
    expect(sources).toEqual([AuditSource.USER, AuditSource.AI_ASSISTANT]);
  });
});
