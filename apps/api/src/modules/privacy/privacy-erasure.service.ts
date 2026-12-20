import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  NotificationType,
  Prisma,
  PrivacyRequestKind,
  PrivacyRequestStatus,
  TaskStatus,
  UserStatus,
} from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import {
  type DeleteFilesJobData,
  PRIVACY_QUEUE,
  PrivacyJobName,
} from '../../queues/queue.constants.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { privacyErrors } from './privacy.errors.js';
import {
  blockersOf,
  ERASED_NAME,
  fullName,
  loadSubject,
  refOf,
  type Subject,
} from './privacy-subject.js';

/** pdpa.md §3: what stays in activities and tasks about an erased person. */
export const ERASED_TEXT = 'Erased';

const normalName = (name: string) =>
  name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Approves an erasure request (pdpa.md §3): one transaction that turns the
 * record into a shell and removes the personal data around it; the private
 * files are deleted by a job once it has committed.
 */
@Injectable()
export class PrivacyErasureService {
  constructor(
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    @InjectQueue(PRIVACY_QUEUE) private readonly queue: Queue,
  ) {}

  async approve(
    id: string,
    typedName: string,
    context: RequestContext,
  ): Promise<void> {
    const storageKeys = await this.transactions.run(async (tx) => {
      const [request] = await tx.$queryRaw<
        {
          kind: PrivacyRequestKind;
          status: PrivacyRequestStatus;
          clientId: string | null;
          ownerId: string | null;
        }[]
      >`
        SELECT kind, status, "clientId", "ownerId"
        FROM privacy_requests WHERE id = ${id}::uuid FOR UPDATE`;
      if (!request) throw privacyErrors.notFound();
      if (request.kind !== PrivacyRequestKind.ERASURE) {
        throw privacyErrors.notErasure();
      }
      if (request.status !== PrivacyRequestStatus.PENDING) {
        throw privacyErrors.notPending();
      }
      const subject = await loadSubject(tx, refOf(request), true);
      if (!subject || subject.erasedAt) throw privacyErrors.recordNotFound();
      if (normalName(typedName) !== normalName(fullName(subject))) {
        throw privacyErrors.nameMismatch();
      }
      // Checked again under the lock: a deal may have opened meanwhile.
      const blockers = await blockersOf(tx, subject);
      if (blockers.length > 0) {
        throw privacyErrors.blocked(blockers.map((blocker) => blocker.label));
      }
      const keys = await this.erase(tx, subject);
      const now = new Date();
      await tx.privacyRequest.update({
        where: { id },
        data: {
          status: PrivacyRequestStatus.COMPLETED,
          handledById: context.actorId,
          completedAt: now,
        },
      });
      // Any other open request on the record has nothing left to act on.
      await tx.privacyRequest.updateMany({
        where: {
          id: { not: id },
          clientId: request.clientId,
          ownerId: request.ownerId,
          status: PrivacyRequestStatus.PENDING,
        },
        data: { status: PrivacyRequestStatus.CANCELLED, completedAt: now },
      });
      await this.audit.record(
        context,
        {
          action: 'privacy.erased',
          entityType: 'PrivacyRequest',
          entityId: id,
          after: { recordType: subject.recordType, recordId: subject.id },
        },
        tx,
      );
      if (subject.agentUserId) {
        await this.notifications.notify(tx, {
          userId: subject.agentUserId,
          actorId: context.actorId,
          type: NotificationType.SYSTEM,
          title:
            subject.recordType === 'CLIENT'
              ? 'A client record you handled was erased'
              : 'An owner record you handled was erased',
          link: null,
          dedupeKey: `privacy-erased:${id}`,
        });
      }
      return keys;
    });
    if (storageKeys.length > 0) {
      const data: DeleteFilesJobData = {
        storageKeys,
        meta: { correlationId: context.requestId },
      };
      await this.queue.add(PrivacyJobName.DELETE_FILES, data, {
        jobId: `${PrivacyJobName.DELETE_FILES}-${id}`,
      });
    }
  }

  /** §3's table, row by row. Returns the private files to delete. */
  private async erase(tx: DbClient, subject: Subject): Promise<string[]> {
    const isClient = subject.recordType === 'CLIENT';
    const where = isClient ? { clientId: subject.id } : { ownerId: subject.id };
    const now = new Date();
    const keys: string[] = [];

    // Notifications that point at the record or its conversation.
    const conversation = await tx.conversation.findFirst({
      where,
      select: { id: true },
    });
    const recordLink = `/${isClient ? 'clients' : 'owners'}/${subject.id}`;
    const links = [
      Prisma.sql`link = ${recordLink}`,
      Prisma.sql`link LIKE ${`${recordLink}/%`}`,
      Prisma.sql`link LIKE ${`${recordLink}?%`}`,
    ];
    if (conversation) {
      links.push(Prisma.sql`link LIKE ${`%?c=${conversation.id}%`}`);
    }
    await tx.$executeRaw`
      DELETE FROM notifications WHERE ${Prisma.join(links, ' OR ')}`;
    // Messages: the conversation and all its messages, for good.
    if (conversation) {
      await tx.conversation.delete({ where: { id: conversation.id } });
    }

    // Assistant conversations that referred to the record, or to a deal or
    // listing of theirs, all of them (ai-assistant.md §7).
    const related = isClient
      ? await tx.deal.findMany({
          where: { clientId: subject.id },
          select: { id: true },
        })
      : await tx.property.findMany({
          where: { ownerId: subject.id },
          select: { id: true },
        });
    const ids = [subject.id, ...related.map((row) => row.id)];
    await tx.$executeRaw`
      DELETE FROM assistant_conversations WHERE id IN (
        SELECT "conversationId" FROM assistant_messages
        WHERE "referencedIds" && ${ids}::uuid[])`;

    // Documents on the record, file and row, at once (signed contract
    // PDFs are kept with their contract).
    const documents = await tx.document.findMany({
      where: { ...where, contractFile: false },
      select: { id: true, storageKey: true },
    });
    if (documents.length > 0) {
      await tx.document.deleteMany({
        where: { id: { in: documents.map((doc) => doc.id) } },
      });
      keys.push(...documents.map((doc) => doc.storageKey));
    }
    // Earlier copies of their data.
    const copies = await tx.privacyRequest.findMany({
      where: { ...where, storageKey: { not: null } },
      select: { storageKey: true },
    });
    keys.push(...copies.map((copy) => copy.storageKey as string));
    await tx.privacyRequest.updateMany({
      where: { ...where, storageKey: { not: null } },
      data: { storageKey: null, fileExpiresAt: now },
    });

    // Activities and tasks: text cleared, type and date kept.
    await tx.activity.updateMany({
      where,
      data: { subject: ERASED_TEXT, body: null },
    });
    await tx.task.updateMany({
      where: {
        ...where,
        status: { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] },
      },
      data: { status: TaskStatus.CANCELLED },
    });
    await tx.task.updateMany({
      where,
      data: { title: ERASED_TEXT, description: null },
    });

    if (isClient) {
      // Viewings stay; what was written about the visit goes.
      await tx.viewing.updateMany({
        where: { clientId: subject.id },
        data: { notes: null, feedback: null, cancelReason: null },
      });
      await tx.savedProperty.deleteMany({ where: { clientId: subject.id } });
      await tx.clientPreference.deleteMany({ where: { clientId: subject.id } });
      await tx.client.update({
        where: { id: subject.id },
        data: {
          ...ERASED_NAME.CLIENT,
          email: null,
          phone: null,
          notes: null,
          lostReason: null,
          userId: null,
          erasedAt: now,
          deletedAt: now,
        },
      });
    } else {
      await tx.owner.update({
        where: { id: subject.id },
        data: {
          ...ERASED_NAME.OWNER,
          email: null,
          phone: null,
          notes: null,
          userId: null,
          erasedAt: now,
          deletedAt: now,
        },
      });
    }

    if (subject.userId) await this.closeLogin(tx, subject.userId, now);
    return keys;
  }

  /**
   * §3: signed out everywhere, name, phone and avatar cleared, the email
   * freed for a new sign-up, and the account can never sign in again.
   */
  private async closeLogin(
    tx: DbClient,
    userId: string,
    now: Date,
  ): Promise<void> {
    await tx.notification.deleteMany({ where: { userId } });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await tx.user.update({
      where: { id: userId },
      data: {
        email: `erased-${userId}@erased.invalid`,
        firstName: ERASED_TEXT,
        lastName: '',
        phone: null,
        avatarStorageKey: null,
        // Not a valid hash: no password can ever match it.
        passwordHash: '!erased',
        emailVerifiedAt: null,
        status: UserStatus.SUSPENDED,
        deletedAt: now,
      },
    });
  }
}
