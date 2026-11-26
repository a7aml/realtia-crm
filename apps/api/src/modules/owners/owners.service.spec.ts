import { ForbiddenException } from '@nestjs/common';
import { OwnerType, UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import type {
  DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import type { AccessService } from '../access/access.service.js';
import type { RecordScope } from '../access/record-scope.js';
import type { AuditService } from '../audit/audit.service.js';
import type { OwnersQueryRepository } from './owners-query.repository.js';
import { OwnerErrorCode } from './owners.errors.js';
import type { OwnersRepository } from './owners.repository.js';
import { OwnersService } from './owners.service.js';
import type { OwnerRecord } from './owners.types.js';

const TX = { tx: true } as unknown as DbClient;
const CONTEXT: RequestContext = {
  actorId: 'user-1',
  requestId: 'req-1',
  ipAddress: '127.0.0.1',
};
const AGENT: AuthUser = {
  id: 'user-1',
  email: 'agent@realtia.test',
  role: UserRole.AGENT,
  firstName: 'Sarah',
  lastName: 'Lim',
  mustChangePassword: false,
};
const OWN_SCOPE: RecordScope = { kind: 'agent', agentProfileId: 'profile-1' };

const owner = (overrides: Partial<OwnerRecord> = {}): OwnerRecord => ({
  id: 'owner-1',
  type: OwnerType.LANDLORD,
  firstName: 'Wei Ming',
  lastName: 'Tan',
  email: 'weiming@example.com',
  phone: '+6591234567',
  notes: null,
  createdAt: new Date('2026-11-01T00:00:00Z'),
  updatedAt: new Date('2026-11-01T00:00:00Z'),
  agentId: 'profile-1',
  agentFirstName: 'Sarah',
  agentLastName: 'Lim',
  ...overrides,
});

const NEW_OWNER = {
  type: OwnerType.SELLER,
  firstName: 'Mei',
  lastName: 'Ong',
  email: 'mei@example.com',
  phone: null,
};

function setup(scope: RecordScope = OWN_SCOPE) {
  const owners = {
    findInScope: vi.fn().mockResolvedValue(owner()),
    findLiveProperties: vi.fn().mockResolvedValue([]),
    hasDuplicate: vi.fn().mockResolvedValue(false),
    create: vi.fn().mockResolvedValue(owner()),
    update: vi.fn().mockResolvedValue(owner()),
    lockForWrite: vi.fn().mockResolvedValue(true),
    countLiveProperties: vi.fn().mockResolvedValue(0),
    softDelete: vi.fn().mockResolvedValue(undefined),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const access = { scopeFor: vi.fn().mockResolvedValue(scope) };
  const transactions = {
    run: vi.fn((work: (tx: DbClient) => Promise<unknown>) => work(TX)),
  };
  const service = new OwnersService(
    owners as unknown as OwnersRepository,
    {} as OwnersQueryRepository,
    access as unknown as AccessService,
    audit as unknown as AuditService,
    transactions as unknown as TransactionRunner,
  );
  return { service, owners, audit };
}

describe('OwnersService', () => {
  describe('create', () => {
    it('assigns the owner to the agent and audits it in the same transaction', async () => {
      const { service, owners, audit } = setup();

      await service.create(AGENT, NEW_OWNER, CONTEXT);

      expect(owners.create).toHaveBeenCalledWith(
        expect.objectContaining({ assignedAgentId: 'profile-1', notes: null }),
        TX,
      );
      expect(audit.record).toHaveBeenCalledWith(
        CONTEXT,
        expect.objectContaining({
          action: 'owner.created',
          entityType: 'Owner',
          before: null,
        }),
        TX,
      );
    });

    it('requires an email or a phone', async () => {
      const { service, owners } = setup();
      await expect(
        service.create(AGENT, { ...NEW_OWNER, email: null }, CONTEXT),
      ).rejects.toMatchObject({ code: OwnerErrorCode.CONTACT_REQUIRED });
      expect(owners.create).not.toHaveBeenCalled();
    });

    it('refuses a duplicate email or phone without saying whose', async () => {
      const { service, owners } = setup();
      owners.hasDuplicate.mockResolvedValue(true);

      const error = await service
        .create(AGENT, NEW_OWNER, CONTEXT)
        .catch((caught: unknown) => caught);

      expect(error).toMatchObject({ code: OwnerErrorCode.DUPLICATE });
      expect(JSON.stringify(error)).not.toContain('profile');
      expect(owners.hasDuplicate).toHaveBeenCalledWith(
        { email: 'mei@example.com', phone: null },
        null,
      );
    });

    it('refuses an admin (safety net behind the role guard)', async () => {
      const { service } = setup({ kind: 'agency' });
      await expect(
        service.create(AGENT, NEW_OWNER, CONTEXT),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('update', () => {
    it('keeps the stored contact when the edit leaves it out', async () => {
      const { service, owners } = setup();

      await service.update(AGENT, 'owner-1', { email: null }, CONTEXT);

      expect(owners.hasDuplicate).toHaveBeenCalledWith(
        { email: null, phone: '+6591234567' },
        'owner-1',
      );
      expect(owners.update).toHaveBeenCalledWith(
        'owner-1',
        { email: null },
        TX,
      );
    });

    it('refuses an edit that removes both email and phone', async () => {
      const { service, owners } = setup();
      await expect(
        service.update(AGENT, 'owner-1', { email: null, phone: null }, CONTEXT),
      ).rejects.toMatchObject({ code: OwnerErrorCode.CONTACT_REQUIRED });
      expect(owners.update).not.toHaveBeenCalled();
    });

    it("answers not found for another agent's owner", async () => {
      const { service, owners } = setup();
      owners.findInScope.mockResolvedValue(null);
      await expect(
        service.update(AGENT, 'owner-2', { firstName: 'X' }, CONTEXT),
      ).rejects.toMatchObject({ code: OwnerErrorCode.NOT_FOUND });
      expect(owners.findInScope).toHaveBeenCalledWith('owner-2', OWN_SCOPE);
    });
  });

  describe('delete', () => {
    it('soft deletes an owner without live properties', async () => {
      const { service, owners, audit } = setup();

      await service.delete(AGENT, 'owner-1', CONTEXT);

      expect(owners.lockForWrite).toHaveBeenCalledWith(
        'owner-1',
        'profile-1',
        TX,
      );
      expect(owners.softDelete).toHaveBeenCalledWith(
        'owner-1',
        expect.any(Date),
        TX,
      );
      expect(audit.record).toHaveBeenCalledWith(
        CONTEXT,
        expect.objectContaining({ action: 'owner.deleted', after: null }),
        TX,
      );
    });

    it('refuses while the owner has live properties', async () => {
      const { service, owners } = setup();
      owners.countLiveProperties.mockResolvedValue(2);
      await expect(
        service.delete(AGENT, 'owner-1', CONTEXT),
      ).rejects.toMatchObject({ code: OwnerErrorCode.HAS_PROPERTIES });
      expect(owners.softDelete).not.toHaveBeenCalled();
    });

    it('answers not found when the owner changed before the lock', async () => {
      const { service, owners } = setup();
      owners.lockForWrite.mockResolvedValue(false);
      await expect(
        service.delete(AGENT, 'owner-1', CONTEXT),
      ).rejects.toMatchObject({ code: OwnerErrorCode.NOT_FOUND });
    });
  });
});
