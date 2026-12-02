import { ForbiddenException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import { recordAccess } from '../access/linked-records.js';
import { AuditService } from '../audit/audit.service.js';

/** Which record type: the login role it takes and its audit entity. */
export type PortalRecordKind = 'client' | 'owner';

const KIND = {
  client: { role: UserRole.CLIENT, entity: 'Client' },
  owner: { role: UserRole.OWNER, entity: 'Owner' },
} as const;

/** Portal link error codes. Documented in docs/errors.md. */
export enum PortalLinkErrorCode {
  RECORD_NOT_FOUND = 'PORTAL_LINK_RECORD_NOT_FOUND',
  NO_CANDIDATE = 'PORTAL_LINK_NO_ACCOUNT',
  ALREADY_LINKED = 'PORTAL_LINK_ALREADY_LINKED',
  NOT_LINKED = 'PORTAL_LINK_NOT_LINKED',
}

const errors = {
  recordNotFound: () =>
    new AppException({
      code: PortalLinkErrorCode.RECORD_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'The client or owner was not found.',
    }),
  noCandidate: () =>
    new AppException({
      code: PortalLinkErrorCode.NO_CANDIDATE,
      status: HttpStatus.CONFLICT,
      message:
        'No portal account with this email can be linked. The person signs up with the same email first.',
    }),
  alreadyLinked: () =>
    new AppException({
      code: PortalLinkErrorCode.ALREADY_LINKED,
      status: HttpStatus.CONFLICT,
      message: 'A portal login is already linked.',
    }),
  notLinked: () =>
    new AppException({
      code: PortalLinkErrorCode.NOT_LINKED,
      status: HttpStatus.CONFLICT,
      message: 'No portal login is linked.',
    }),
};

export interface PortalAccount {
  id: string;
  email: string;
  name: string;
  active: boolean;
}

export interface PortalLoginState {
  linked: PortalAccount | null;
  /** A same-email account of the right role, linked to no record. */
  candidate: PortalAccount | null;
  canLink: boolean;
  canUnlink: boolean;
}

interface RecordRow {
  id: string;
  email: string | null;
  assignedAgentId: string | null;
  userId: string | null;
}

const toAccount = (user: {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: UserStatus;
  deletedAt: Date | null;
}): PortalAccount => ({
  id: user.id,
  email: user.email,
  name: `${user.firstName} ${user.lastName}`.trim(),
  active: user.status === UserStatus.ACTIVE && user.deletedAt === null,
});

const USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  status: true,
  deletedAt: true,
} as const;

/**
 * Linking a portal login to a client or owner (messages.md §2): the
 * record's agent links a same-email account of the right role; only an
 * admin unlinks. Both are audited.
 */
@Injectable()
export class PortalLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async state(
    user: AuthUser,
    kind: PortalRecordKind,
    id: string,
  ): Promise<PortalLoginState> {
    const scope = await this.access.scopeFor(user);
    const record = await this.findRecord(kind, id, this.prisma);
    if (!record || !recordAccess.owns(scope, record.assignedAgentId)) {
      throw errors.recordNotFound();
    }
    const linked = record.userId
      ? await this.prisma.user.findUnique({
          where: { id: record.userId },
          select: USER_SELECT,
        })
      : null;
    const candidate = linked ? null : await this.candidate(kind, record);
    const isAgent = scope.kind === 'agent';
    return {
      linked: linked ? toAccount(linked) : null,
      candidate: candidate ? toAccount(candidate) : null,
      canLink: isAgent && !linked && candidate !== null,
      canUnlink: !isAgent && linked !== null,
    };
  }

  /** The record's agent links the same-email account. */
  async link(
    user: AuthUser,
    kind: PortalRecordKind,
    id: string,
    context: RequestContext,
  ): Promise<PortalLoginState> {
    const scope = await this.access.scopeFor(user);
    if (scope.kind !== 'agent') throw new ForbiddenException();
    await this.transactions.run(async (tx) => {
      const record = await this.findRecord(kind, id, tx, true);
      if (!record || !recordAccess.owns(scope, record.assignedAgentId)) {
        throw errors.recordNotFound();
      }
      if (record.userId) throw errors.alreadyLinked();
      const candidate = await this.candidate(kind, record, tx);
      if (!candidate) throw errors.noCandidate();
      await this.setUser(kind, id, candidate.id, tx);
      await this.audit.record(
        context,
        {
          action: `${kind}.portal_linked`,
          entityType: KIND[kind].entity,
          entityId: id,
          after: { userId: candidate.id },
        },
        tx,
      );
    });
    return this.state(user, kind, id);
  }

  /** Admins only (decisions): the login loses access to the record. */
  async unlink(
    user: AuthUser,
    kind: PortalRecordKind,
    id: string,
    context: RequestContext,
  ): Promise<PortalLoginState> {
    const scope = await this.access.scopeFor(user);
    if (scope.kind !== 'agency') throw new ForbiddenException();
    await this.transactions.run(async (tx) => {
      const record = await this.findRecord(kind, id, tx, true);
      if (!record) throw errors.recordNotFound();
      if (!record.userId) throw errors.notLinked();
      await this.setUser(kind, id, null, tx);
      await this.audit.record(
        context,
        {
          action: `${kind}.portal_unlinked`,
          entityType: KIND[kind].entity,
          entityId: id,
          before: { userId: record.userId },
        },
        tx,
      );
    });
    return this.state(user, kind, id);
  }

  private async findRecord(
    kind: PortalRecordKind,
    id: string,
    db: DbClient,
    lock = false,
  ): Promise<RecordRow | null> {
    // Allowlisted table names (security rules §3: no user strings in SQL).
    const table = kind === 'client' ? Prisma.sql`clients` : Prisma.sql`owners`;
    const rows = await db.$queryRaw<RecordRow[]>`
      SELECT id, email, "assignedAgentId", "userId" FROM ${table}
      WHERE id = ${id}::uuid AND "deletedAt" IS NULL
      ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
    return rows[0] ?? null;
  }

  /** Same email (any case), the right role, live, and linked to no record. */
  private async candidate(
    kind: PortalRecordKind,
    record: RecordRow,
    db: DbClient = this.prisma,
  ) {
    if (!record.email) return null;
    const user = await db.user.findFirst({
      where: {
        email: { equals: record.email, mode: 'insensitive' },
        role: KIND[kind].role,
        deletedAt: null,
      },
      select: {
        ...USER_SELECT,
        client: { select: { id: true } },
        owner: { select: { id: true } },
      },
    });
    if (!user || user.client || user.owner) return null;
    return user;
  }

  private async setUser(
    kind: PortalRecordKind,
    id: string,
    userId: string | null,
    db: DbClient,
  ): Promise<void> {
    if (kind === 'client') {
      await db.client.update({ where: { id }, data: { userId } });
    } else {
      await db.owner.update({ where: { id }, data: { userId } });
    }
  }
}
