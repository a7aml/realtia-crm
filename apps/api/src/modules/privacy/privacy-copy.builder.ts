import { writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationType,
  type Prisma,
  PrivacyRequestKind,
  PrivacyRequestStatus,
  UserRole,
} from '../../generated/prisma/client.js';
import { systemContext } from '../../common/auth/request-context.decorator.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { refOf, type SubjectRef } from './privacy-subject.js';

/** pdpa.md §2: the copy can be downloaded for 7 days. */
export const PRIVACY_COPY_KEEP_DAYS = 7;
const DAY_MS = 86_400_000;

export type CopyOutcome = 'READY' | 'SKIPPED';

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;
const money = (value: Prisma.Decimal | null | undefined) =>
  value === null || value === undefined ? null : value.toFixed(2);

/**
 * Builds the JSON copy of an access request (pdpa.md §2) in the worker.
 * Never in it: other people's data (the other side is "buyer", "tenant"
 * or "owner"), agents' notes, commissions, the audit log.
 */
@Injectable()
export class PrivacyCopyBuilder {
  private readonly logger = new Logger(PrivacyCopyBuilder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Idempotent: only a PENDING access request is built. `lastAttempt`
   * marks it FAILED when the error will not be retried, so the person can
   * ask again.
   */
  async build(
    requestId: string,
    lastAttempt: boolean,
    correlationId: string | null,
  ): Promise<CopyOutcome> {
    const request = await this.prisma.privacyRequest.findFirst({
      where: {
        id: requestId,
        kind: PrivacyRequestKind.ACCESS,
        status: PrivacyRequestStatus.PENDING,
      },
      select: { clientId: true, ownerId: true, requestedById: true },
    });
    if (!request) return 'SKIPPED';
    const ref = refOf(request);
    const file = join(tmpdir(), `realtia-privacy-${requestId}.json`);
    try {
      const copy = await this.copyOf(ref);
      if (!copy) {
        await this.finish(requestId, PrivacyRequestStatus.CANCELLED);
        return 'SKIPPED';
      }
      await writeFile(file, JSON.stringify(copy, null, 2), 'utf8');
      const folder = `privacy/${ref.recordType.toLowerCase()}-${ref.id}`;
      const stored = await this.storage.uploadPrivateFile(folder, file, 'json');
      const now = new Date();
      const done = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.privacyRequest.updateMany({
          where: { id: requestId, status: PrivacyRequestStatus.PENDING },
          data: {
            status: PrivacyRequestStatus.COMPLETED,
            storageKey: stored.storageKey,
            completedAt: now,
            fileExpiresAt: new Date(
              now.getTime() + PRIVACY_COPY_KEEP_DAYS * DAY_MS,
            ),
          },
        });
        if (updated.count === 0) return false;
        await this.audit.record(
          systemContext(correlationId),
          {
            action: 'privacy.export_ready',
            entityType: 'privacy_request',
            entityId: requestId,
          },
          tx,
        );
        await this.notifyRequester(tx, requestId, request.requestedById);
        return true;
      });
      if (!done) {
        // Cancelled or erased meanwhile: the file must not stay.
        await this.storage.deletePrivateDocument(stored.storageKey);
        return 'SKIPPED';
      }
      return 'READY';
    } catch (error) {
      this.logger.error('Privacy copy failed', {
        requestId,
        error: error instanceof Error ? error.message : String(error),
      });
      if (lastAttempt)
        await this.finish(requestId, PrivacyRequestStatus.FAILED);
      throw error;
    } finally {
      await unlink(file).catch(() => undefined);
    }
  }

  private async finish(
    requestId: string,
    status: PrivacyRequestStatus,
  ): Promise<void> {
    await this.prisma.privacyRequest.updateMany({
      where: { id: requestId, status: PrivacyRequestStatus.PENDING },
      data: { status, completedAt: new Date() },
    });
  }

  /** §5: the person (portal) or the admin who asked for them. */
  private async notifyRequester(
    tx: Prisma.TransactionClient,
    requestId: string,
    requestedById: string | null,
  ): Promise<void> {
    if (!requestedById) return;
    const user = await tx.user.findUnique({
      where: { id: requestedById },
      select: { role: true },
    });
    const admin = user?.role === UserRole.ADMIN;
    await this.notifications.notify(tx, {
      userId: requestedById,
      actorId: null,
      type: NotificationType.SYSTEM,
      title: admin
        ? 'The copy of personal data you asked for is ready'
        : 'Your copy of your data is ready',
      body: 'Download it within 7 days.',
      link: admin ? `/admin/privacy-requests/${requestId}` : '/account',
      dedupeKey: `privacy-ready:${requestId}`,
    });
  }

  /** The copy itself; null when the record is gone or already erased. */
  async copyOf(ref: SubjectRef): Promise<Record<string, unknown> | null> {
    return ref.recordType === 'CLIENT'
      ? this.clientCopy(ref.id)
      : this.ownerCopy(ref.id);
  }

  private async clientCopy(id: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, erasedAt: null },
      include: {
        preference: true,
        savedProperties: {
          include: { property: { select: { title: true, city: true } } },
          orderBy: { createdAt: 'asc' },
        },
        viewings: {
          include: { property: { select: { title: true } } },
          orderBy: { scheduledAt: 'asc' },
        },
      },
    });
    if (!client) return null;
    const deals = await this.dealsOf({ clientId: id }, 'CLIENT');
    const p = client.preference;
    return {
      generatedAt: new Date().toISOString(),
      about: 'The personal data the agency holds about you as a client.',
      record: {
        firstName: client.firstName,
        lastName: client.lastName,
        email: client.email,
        phone: client.phone,
        intent: client.intent,
        status: client.status,
        createdAt: iso(client.createdAt),
      },
      account: await this.accountOf(client.userId),
      preferences: p
        ? {
            listingType: p.listingType,
            minBudget: money(p.minBudget),
            maxBudget: money(p.maxBudget),
            currency: p.currency,
            propertyTypes: p.propertyTypes,
            areas: p.areas,
            minBedrooms: p.minBedrooms,
            maxBedrooms: p.maxBedrooms,
            minBathrooms: p.minBathrooms,
            minSizeSqm: money(p.minSizeSqm),
            maxSizeSqm: money(p.maxSizeSqm),
            mustHaves: p.mustHaves,
            moveInDate: iso(p.moveInDate),
          }
        : null,
      savedListings: client.savedProperties.map((saved) => ({
        property: saved.property.title,
        city: saved.property.city,
        savedAt: iso(saved.createdAt),
      })),
      viewings: client.viewings.map((viewing) => ({
        date: iso(viewing.scheduledAt),
        property: viewing.property.title,
        status: viewing.status,
      })),
      deals,
      messages: await this.messagesOf({ clientId: id }, client.userId),
      notifications: await this.notificationsOf(client.userId),
      documents: await this.documentsOf({ clientId: id }),
    };
  }

  private async ownerCopy(id: string) {
    const owner = await this.prisma.owner.findFirst({
      where: { id, erasedAt: null },
      include: {
        properties: {
          where: { deletedAt: null },
          select: {
            title: true,
            addressLine: true,
            city: true,
            status: true,
            listingType: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!owner) return null;
    return {
      generatedAt: new Date().toISOString(),
      about: 'The personal data the agency holds about you as an owner.',
      record: {
        firstName: owner.firstName,
        lastName: owner.lastName,
        email: owner.email,
        phone: owner.phone,
        type: owner.type,
        createdAt: iso(owner.createdAt),
      },
      account: await this.accountOf(owner.userId),
      properties: owner.properties.map((property) => ({
        title: property.title,
        address: property.addressLine,
        city: property.city,
        listingType: property.listingType,
        status: property.status,
        listedAt: iso(property.createdAt),
      })),
      deals: await this.dealsOf({ property: { ownerId: id } }, 'OWNER'),
      messages: await this.messagesOf({ ownerId: id }, owner.userId),
      notifications: await this.notificationsOf(owner.userId),
      documents: await this.documentsOf({ ownerId: id }),
    };
  }

  private async accountOf(userId: string | null) {
    if (!userId) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
    return user
      ? {
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          createdAt: iso(user.createdAt),
          lastSignInAt: iso(user.lastLoginAt),
        }
      : null;
  }

  /** Deals with offers and a contract summary; no commission, no names. */
  private async dealsOf(
    where: Prisma.DealWhereInput,
    side: 'CLIENT' | 'OWNER',
  ) {
    const deals = await this.prisma.deal.findMany({
      where: { ...where, deletedAt: null },
      include: {
        property: { select: { title: true } },
        offers: { orderBy: { createdAt: 'asc' } },
        contract: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return deals.map((deal) => {
      const otherSide =
        side === 'OWNER'
          ? deal.dealType === 'RENT'
            ? 'tenant'
            : 'buyer'
          : 'owner';
      return {
        property: deal.property.title,
        dealType: deal.dealType,
        stage: deal.stage,
        createdAt: iso(deal.createdAt),
        closedAt: iso(deal.closedAt),
        offers: deal.offers.map((offer) => ({
          madeBy: offer.madeBy === side ? 'you' : otherSide,
          amount: money(offer.amount),
          currency: offer.currency,
          status: offer.status,
          conditions: offer.conditions,
          createdAt: iso(offer.createdAt),
        })),
        contract: deal.contract
          ? {
              type: deal.contract.type,
              status: deal.contract.status,
              price: money(deal.contract.price),
              deposit: money(deal.contract.deposit),
              currency: deal.contract.currency,
              startDate: iso(deal.contract.startDate),
              endDate: iso(deal.contract.endDate),
              signedAt: iso(deal.contract.signedAt),
            }
          : null,
      };
    });
  }

  /** Messages they sent and received; the agent is "agent". */
  private async messagesOf(
    where: Prisma.ConversationWhereInput,
    userId: string | null,
  ) {
    const messages = await this.prisma.message.findMany({
      where: { conversation: where, deletedAt: null },
      select: { senderId: true, body: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return messages.map((message) => ({
      from: message.senderId === userId ? 'you' : 'agent',
      body: message.body,
      sentAt: iso(message.createdAt),
    }));
  }

  private async notificationsOf(userId: string | null) {
    if (!userId) return [];
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      select: { title: true, body: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      title: row.title,
      body: row.body,
      sentAt: iso(row.createdAt),
    }));
  }

  /** §2: listed, not attached. */
  private async documentsOf(where: Prisma.DocumentWhereInput) {
    const rows = await this.prisma.document.findMany({
      where: { ...where, deletedAt: null },
      select: { fileName: true, type: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      name: row.fileName,
      type: row.type,
      uploadedAt: iso(row.createdAt),
    }));
  }
}
