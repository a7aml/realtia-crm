import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  NotificationType,
  Prisma,
  PrivacyRequestKind,
  PrivacyRequestStatus,
} from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { PRIVACY_QUEUE } from '../../queues/queue.constants.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type {
  CreatePrivacyRequestDto,
  ListPrivacyRequestsQueryDto,
  MyPrivacyRequestDto,
  PrivacyDownloadDto,
  PrivacyRequestDetailDto,
  PrivacyRequestDto,
  PrivacyRequestPageDto,
} from './dto/privacy.dto.js';
import { privacyErrors } from './privacy.errors.js';
import { enqueueCopy, notifyAdmins } from './privacy-notify.js';
import {
  columnsOf,
  fullName,
  loadSubject,
  previewOf,
  refOf,
  type SubjectRef,
  subjectOfUser,
} from './privacy-subject.js';

/** pdpa.md §1: requests are answered within 30 days. */
export const PRIVACY_DUE_DAYS = 30;
/** pdpa.md §2: download links work for 5 minutes, like exports. */
export const PRIVACY_DOWNLOAD_TTL_SECONDS = 5 * 60;
const MY_REQUESTS_LIMIT = 20;
const DAY_MS = 86_400_000;
const UNIQUE_VIOLATION = 'P2002';

const REQUEST_INCLUDE = {
  client: { select: { firstName: true, lastName: true } },
  owner: { select: { firstName: true, lastName: true } },
  requestedBy: { select: { firstName: true, lastName: true, role: true } },
  handledBy: { select: { firstName: true, lastName: true } },
} satisfies Prisma.PrivacyRequestInclude;

type RequestRow = Prisma.PrivacyRequestGetPayload<{
  include: typeof REQUEST_INCLUDE;
}>;

const downloadable = (
  row: {
    kind: PrivacyRequestKind;
    status: PrivacyRequestStatus;
    storageKey: string | null;
    fileExpiresAt: Date | null;
  },
  now: Date,
) =>
  row.kind === PrivacyRequestKind.ACCESS &&
  row.status === PrivacyRequestStatus.COMPLETED &&
  row.storageKey !== null &&
  (row.fileExpiresAt === null || row.fileExpiresAt > now);

const toMyDto = (
  row: Prisma.PrivacyRequestGetPayload<object>,
  now: Date,
): MyPrivacyRequestDto => ({
  id: row.id,
  kind: row.kind,
  status: row.status,
  refusalReason: row.refusalReason,
  downloadable: downloadable(row, now),
  fileExpiresAt: row.fileExpiresAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  completedAt: row.completedAt?.toISOString() ?? null,
});

const toDto = (row: RequestRow, now: Date): PrivacyRequestDto => {
  const person = row.client ?? row.owner;
  return {
    ...toMyDto(row, now),
    recordType: row.clientId ? 'CLIENT' : 'OWNER',
    recordId: (row.clientId ?? row.ownerId) as string,
    personName: person ? fullName(person) : '',
    requestedByName: row.requestedBy ? fullName(row.requestedBy) : null,
    handledByName: row.handledBy ? fullName(row.handledBy) : null,
    dueAt: row.dueAt.toISOString(),
    overdue: row.status === PrivacyRequestStatus.PENDING && row.dueAt < now,
  };
};

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}

/**
 * Personal data requests (pdpa.md): portal self-service and the admin's
 * list. Erasure itself is PrivacyErasureService; the copy is built by a job.
 */
@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @InjectQueue(PRIVACY_QUEUE) private readonly queue: Queue,
  ) {}

  // ── Portal (the signed-in client or owner) ──────────────────────────

  async myRequests(userId: string): Promise<MyPrivacyRequestDto[]> {
    const ref = await this.ownRecord(userId);
    const rows = await this.prisma.privacyRequest.findMany({
      where: columnsOf(ref),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MY_REQUESTS_LIMIT,
    });
    const now = new Date();
    return rows.map((row) => toMyDto(row, now));
  }

  /** §2: self-service, built by a job in about a minute. */
  async requestAccess(context: RequestContext): Promise<MyPrivacyRequestDto> {
    const ref = await this.ownRecord(context.actorId);
    const row = await this.create(PrivacyRequestKind.ACCESS, ref, context);
    return toMyDto(row, new Date());
  }

  /** §3: confirmed by typing the account email; waits for an admin. */
  async requestErasure(
    email: string,
    context: RequestContext,
  ): Promise<MyPrivacyRequestDto> {
    const ref = await this.ownRecord(context.actorId);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: context.actorId },
      select: { email: true },
    });
    if (user.email.toLowerCase() !== email.toLowerCase()) {
      throw privacyErrors.emailMismatch();
    }
    const row = await this.create(PrivacyRequestKind.ERASURE, ref, context);
    return toMyDto(row, new Date());
  }

  /** §3: the person may cancel an erasure request while it waits. */
  async cancelMine(
    id: string,
    context: RequestContext,
  ): Promise<MyPrivacyRequestDto> {
    const ref = await this.ownRecord(context.actorId);
    const row = await this.transactions.run(async (tx) => {
      const found = await tx.privacyRequest.findFirst({
        where: { id, ...columnsOf(ref), kind: PrivacyRequestKind.ERASURE },
        select: { id: true },
      });
      if (!found) throw privacyErrors.notFound();
      const done = await tx.privacyRequest.updateMany({
        where: { id, status: PrivacyRequestStatus.PENDING },
        data: {
          status: PrivacyRequestStatus.CANCELLED,
          completedAt: new Date(),
        },
      });
      if (done.count === 0) throw privacyErrors.notPending();
      await this.audit.record(
        context,
        {
          action: 'privacy.cancelled',
          entityType: 'privacy_request',
          entityId: id,
        },
        tx,
      );
      return tx.privacyRequest.findUniqueOrThrow({ where: { id } });
    });
    return toMyDto(row, new Date());
  }

  async downloadMine(userId: string, id: string): Promise<PrivacyDownloadDto> {
    const ref = await this.ownRecord(userId);
    const row = await this.prisma.privacyRequest.findFirst({
      where: { id, ...columnsOf(ref), kind: PrivacyRequestKind.ACCESS },
    });
    if (!row) throw privacyErrors.notFound();
    return this.downloadOf(row);
  }

  // ── Admin ────────────────────────────────────────────────────────────

  async list(
    query: ListPrivacyRequestsQueryDto,
  ): Promise<PrivacyRequestPageDto> {
    const where: Prisma.PrivacyRequestWhereInput = {
      status: query.status,
      kind: query.kind,
      clientId: query.clientId,
      ownerId: query.ownerId,
    };
    const [rows, total] = await Promise.all([
      this.prisma.privacyRequest.findMany({
        where,
        include: REQUEST_INCLUDE,
        // Open requests first, the soonest due on top; then the newest.
        orderBy: [{ status: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.privacyRequest.count({ where }),
    ]);
    const now = new Date();
    return {
      items: rows.map((row) => toDto(row, now)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async detail(id: string): Promise<PrivacyRequestDetailDto> {
    const row = await this.prisma.privacyRequest.findUnique({
      where: { id },
      include: REQUEST_INCLUDE,
    });
    if (!row) throw privacyErrors.notFound();
    let preview = null;
    if (
      row.kind === PrivacyRequestKind.ERASURE &&
      row.status === PrivacyRequestStatus.PENDING
    ) {
      const subject = await loadSubject(this.prisma, refOf(row));
      if (subject) preview = await previewOf(this.prisma, subject);
    }
    return { ...toDto(row, new Date()), preview };
  }

  /** §2–3: a request the admin records for someone (e.g. by phone). */
  async createForRecord(
    input: CreatePrivacyRequestDto,
    context: RequestContext,
  ): Promise<PrivacyRequestDetailDto> {
    if ((input.clientId ? 1 : 0) + (input.ownerId ? 1 : 0) !== 1) {
      throw privacyErrors.recordNotFound();
    }
    const ref: SubjectRef = input.clientId
      ? { recordType: 'CLIENT', id: input.clientId }
      : { recordType: 'OWNER', id: input.ownerId as string };
    const row = await this.create(input.kind, ref, context);
    return this.detail(row.id);
  }

  /** §3: refused with a reason; the person hears why. */
  async refuse(
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<PrivacyRequestDetailDto> {
    await this.transactions.run(async (tx) => {
      const row = await tx.privacyRequest.findUnique({ where: { id } });
      if (!row) throw privacyErrors.notFound();
      if (row.kind !== PrivacyRequestKind.ERASURE) {
        throw privacyErrors.notErasure();
      }
      const done = await tx.privacyRequest.updateMany({
        where: { id, status: PrivacyRequestStatus.PENDING },
        data: {
          status: PrivacyRequestStatus.REFUSED,
          refusalReason: reason,
          handledById: context.actorId,
          completedAt: new Date(),
        },
      });
      if (done.count === 0) throw privacyErrors.notPending();
      await this.audit.record(
        context,
        {
          action: 'privacy.refused',
          entityType: 'privacy_request',
          entityId: id,
        },
        tx,
      );
      const subject = await loadSubject(tx, refOf(row));
      if (subject?.userId) {
        await this.notifications.notify(tx, {
          userId: subject.userId,
          actorId: context.actorId,
          type: NotificationType.SYSTEM,
          title: 'Your request to delete your data was refused',
          body: reason,
          link: '/account',
          dedupeKey: `privacy-refused:${id}`,
        });
      }
    });
    return this.detail(id);
  }

  async download(id: string): Promise<PrivacyDownloadDto> {
    const row = await this.prisma.privacyRequest.findUnique({ where: { id } });
    if (!row || row.kind !== PrivacyRequestKind.ACCESS) {
      throw privacyErrors.notFound();
    }
    return this.downloadOf(row);
  }

  // ── Shared ───────────────────────────────────────────────────────────

  private async ownRecord(userId: string): Promise<SubjectRef> {
    const ref = await subjectOfUser(this.prisma, userId);
    if (!ref) throw privacyErrors.notLinked();
    return ref;
  }

  private downloadOf(row: {
    kind: PrivacyRequestKind;
    status: PrivacyRequestStatus;
    storageKey: string | null;
    fileExpiresAt: Date | null;
  }): PrivacyDownloadDto {
    const now = new Date();
    if (downloadable(row, now)) {
      return {
        url: this.storage.privateDocumentUrl(
          row.storageKey as string,
          PRIVACY_DOWNLOAD_TTL_SECONDS,
        ),
        expiresAt: new Date(
          now.getTime() + PRIVACY_DOWNLOAD_TTL_SECONDS * 1000,
        ).toISOString(),
      };
    }
    if (row.status === PrivacyRequestStatus.COMPLETED) {
      throw privacyErrors.fileExpired();
    }
    throw privacyErrors.fileNotReady();
  }

  /**
   * One open request of each kind per record (a partial unique index backs
   * the check). An access request is queued for the copy job at once.
   */
  private async create(
    kind: PrivacyRequestKind,
    ref: SubjectRef,
    context: RequestContext,
  ) {
    try {
      const created = await this.transactions.run(async (tx) => {
        const subject = await loadSubject(tx, ref, true);
        if (!subject || subject.erasedAt) throw privacyErrors.recordNotFound();
        const open = await tx.privacyRequest.count({
          where: {
            ...columnsOf(ref),
            kind,
            status: PrivacyRequestStatus.PENDING,
          },
        });
        if (open > 0) throw privacyErrors.alreadyPending();
        const now = new Date();
        const row = await tx.privacyRequest.create({
          data: {
            kind,
            ...columnsOf(ref),
            requestedById: context.actorId,
            dueAt: new Date(now.getTime() + PRIVACY_DUE_DAYS * DAY_MS),
          },
        });
        await this.audit.record(
          context,
          {
            action: 'privacy.requested',
            entityType: 'privacy_request',
            entityId: row.id,
            after: { kind, recordType: ref.recordType, recordId: ref.id },
          },
          tx,
        );
        if (kind === PrivacyRequestKind.ERASURE) {
          await notifyAdmins(this.notifications, tx, context.actorId, {
            title: 'New request to erase personal data',
            link: `/admin/privacy-requests/${row.id}`,
            dedupeKey: `privacy-new:${row.id}`,
          });
        }
        return row;
      });
      if (kind === PrivacyRequestKind.ACCESS) {
        await enqueueCopy(this.queue, created.id, context.requestId);
      }
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) throw privacyErrors.alreadyPending();
      throw error;
    }
  }
}
