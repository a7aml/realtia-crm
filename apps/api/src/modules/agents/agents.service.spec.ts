import { UserStatus } from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import type { AppConfigService } from '../../config/app-config.service.js';
import type { AuditService } from '../audit/audit.service.js';
import type { SessionsService } from '../auth/services/sessions.service.js';
import type { AgentsQueryRepository } from './agents-query.repository.js';
import type { AgentsRepository } from './agents.repository.js';
import { AgentsService } from './agents.service.js';
import type { AgentRecord, AgentStatsRow } from './agents.types.js';

vi.mock('../../common/security/password-hasher.js', () => ({
  hashPassword: vi.fn((password: string) =>
    Promise.resolve(`hash:${password}`),
  ),
}));

const CONTEXT: RequestContext = {
  actorId: 'admin-1',
  requestId: 'req-1',
  ipAddress: '127.0.0.1',
};

const AGENT: AgentRecord = {
  id: 'agent-1',
  profileId: 'profile-1',
  firstName: 'Sarah',
  lastName: 'Lim',
  email: 'sarah@example.com',
  phone: '+6591234501',
  status: UserStatus.ACTIVE,
  mustChangePassword: false,
  lastLoginAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  licenseNumber: 'R012345A',
  saleCommissionRate: '2.00',
  rentalCommissionRate: '100.00',
};

const STATS: AgentStatsRow = {
  activeClients: 0,
  activeDeals: 0,
  wonMonthCount: 0,
  wonMonthValue: '0',
  wonYearCount: 0,
  wonYearValue: '0',
  pendingCommissionCount: 0,
  pendingCommissionValue: '0',
};

const NEW_AGENT = {
  firstName: 'Marcus',
  lastName: 'Ng',
  email: '  Marcus.Ng@Example.com ',
  phone: '+6591234504',
  licenseNumber: 'R045678D',
  saleCommissionRate: 2,
  rentalCommissionRate: 100,
};

function setup(agent: AgentRecord | null = AGENT) {
  const agents = {
    findById: vi.fn().mockResolvedValue(agent),
    isEmailTaken: vi.fn().mockResolvedValue(false),
    isLicenseTaken: vi.fn().mockResolvedValue(false),
    create: vi.fn().mockResolvedValue(AGENT.id),
    update: vi.fn().mockResolvedValue(undefined),
    setTemporaryPassword: vi.fn().mockResolvedValue(undefined),
    setStatus: vi.fn().mockResolvedValue(undefined),
    hasRelatedRecords: vi.fn().mockResolvedValue(false),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const queries = { stats: vi.fn().mockResolvedValue(STATS) };
  const sessions = { revokeAll: vi.fn().mockResolvedValue(undefined) };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const config = {
    agency: { currency: 'SGD', timeZone: 'Asia/Singapore' },
  };
  const service = new AgentsService(
    agents as unknown as AgentsRepository,
    queries as unknown as AgentsQueryRepository,
    sessions as unknown as SessionsService,
    audit as unknown as AuditService,
    config as unknown as AppConfigService,
  );
  return { service, agents, sessions, audit };
}

describe('AgentsService', () => {
  describe('create', () => {
    it('normalises the email, generates a password and audits without it', async () => {
      const { service, agents, audit } = setup();

      const result = await service.create(NEW_AGENT, CONTEXT);

      expect(result.temporaryPassword).toHaveLength(16);
      expect(agents.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'marcus.ng@example.com',
          saleCommissionRate: '2.00',
          rentalCommissionRate: '100.00',
          passwordHash: `hash:${result.temporaryPassword}`,
        }),
      );
      const entry = JSON.stringify(audit.record.mock.calls);
      expect(entry).toContain('agent.created');
      expect(entry).not.toContain(result.temporaryPassword);
      expect(entry).not.toContain('hash:');
    });

    it('uses a typed temporary password that passes the policy', async () => {
      const { service } = setup();

      const result = await service.create(
        { ...NEW_AGENT, temporaryPassword: 'harbour-violet-kettle-88' },
        CONTEXT,
      );

      expect(result.temporaryPassword).toBe('harbour-violet-kettle-88');
    });

    it('rejects a weak typed password on the temporaryPassword field', async () => {
      const { service, agents } = setup();

      await expect(
        service.create(
          { ...NEW_AGENT, temporaryPassword: 'password' },
          CONTEXT,
        ),
      ).rejects.toMatchObject({ code: 'AUTH_WEAK_PASSWORD' });
      expect(agents.create).not.toHaveBeenCalled();
    });

    it.each([
      ['isEmailTaken', 'AGENT_EMAIL_TAKEN'],
      ['isLicenseTaken', 'AGENT_LICENSE_TAKEN'],
    ] as const)('stops when %s', async (check, code) => {
      const { service, agents } = setup();
      agents[check].mockResolvedValue(true);

      await expect(service.create(NEW_AGENT, CONTEXT)).rejects.toMatchObject({
        code,
      });
      expect(agents.create).not.toHaveBeenCalled();
    });
  });

  it('answers AGENT_NOT_FOUND for an unknown id', async () => {
    const { service } = setup(null);

    await expect(service.get('missing')).rejects.toMatchObject({
      code: 'AGENT_NOT_FOUND',
    });
  });

  it('update ignores the agent’s own email when checking uniqueness', async () => {
    const { service, agents } = setup();

    await service.update(AGENT.id, { email: 'SARAH@example.com' }, CONTEXT);

    expect(agents.isEmailTaken).toHaveBeenCalledWith(
      'sarah@example.com',
      AGENT.id,
    );
    expect(agents.update).toHaveBeenCalled();
  });

  it('resetPassword stores a new hash and ends every session', async () => {
    const { service, agents, sessions } = setup();

    const { temporaryPassword } = await service.resetPassword(
      AGENT.id,
      undefined,
      CONTEXT,
    );

    expect(agents.setTemporaryPassword).toHaveBeenCalledWith(
      AGENT.id,
      `hash:${temporaryPassword}`,
    );
    expect(sessions.revokeAll).toHaveBeenCalledWith(AGENT.id);
  });

  describe('suspend and reactivate', () => {
    it('suspends and revokes sessions', async () => {
      const { service, agents, sessions } = setup();

      await service.suspend(AGENT.id, CONTEXT);

      expect(agents.setStatus).toHaveBeenCalledWith(
        AGENT.id,
        UserStatus.SUSPENDED,
      );
      expect(sessions.revokeAll).toHaveBeenCalledWith(AGENT.id);
    });

    it('refuses to suspend twice', async () => {
      const { service, agents } = setup({
        ...AGENT,
        status: UserStatus.SUSPENDED,
      });

      await expect(service.suspend(AGENT.id, CONTEXT)).rejects.toMatchObject({
        code: 'AGENT_ALREADY_SUSPENDED',
      });
      expect(agents.setStatus).not.toHaveBeenCalled();
    });

    it('refuses to reactivate an active agent', async () => {
      const { service } = setup();

      await expect(service.reactivate(AGENT.id, CONTEXT)).rejects.toMatchObject(
        { code: 'AGENT_ALREADY_ACTIVE' },
      );
    });
  });

  describe('delete', () => {
    it('deletes an agent who never signed in and has no records', async () => {
      const { service, agents } = setup();

      await service.delete(AGENT.id, CONTEXT);

      expect(agents.delete).toHaveBeenCalledWith(AGENT);
    });

    it('refuses once the agent has signed in', async () => {
      const { service, agents } = setup({ ...AGENT, lastLoginAt: new Date() });

      await expect(service.delete(AGENT.id, CONTEXT)).rejects.toMatchObject({
        code: 'AGENT_HAS_HISTORY',
      });
      expect(agents.delete).not.toHaveBeenCalled();
    });

    it('refuses when related records exist', async () => {
      const { service, agents } = setup();
      agents.hasRelatedRecords.mockResolvedValue(true);

      await expect(service.delete(AGENT.id, CONTEXT)).rejects.toMatchObject({
        code: 'AGENT_HAS_HISTORY',
      });
    });
  });
});
