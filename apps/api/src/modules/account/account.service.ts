import { Injectable } from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { MediaQueueService } from '../../common/storage/media-queue.service.js';
import { storageErrors } from '../../common/storage/storage.errors.js';
import {
  StorageService,
  type UploadTicket,
} from '../../common/storage/storage.service.js';
import { findUploadedImageProblem } from '../../common/storage/uploaded-image.check.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { type AuditSnapshot, AuditService } from '../audit/audit.service.js';
import { accountErrors } from './account.errors.js';
import {
  type AccountChanges,
  type AccountRecord,
  AccountRepository,
} from './account.repository.js';
import type { AccountDto, UpdateAccountDto } from './dto/account.dto.js';

/** account.md §2: avatars are smaller than listing photos. */
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_WIDTH = 256;
const avatarFolder = (userId: string) => `avatars/${userId}`;

const snapshot = (record: AccountRecord): AuditSnapshot => ({
  firstName: record.firstName,
  lastName: record.lastName,
  phone: record.phone,
  // The storage key (not a link), so a replaced photo shows as a change.
  avatar: record.avatarStorageKey,
});

/** Only the fields that changed, for the audit row. */
function changedOnly(before: AuditSnapshot, after: AuditSnapshot) {
  const keys = Object.keys(after).filter((key) => before[key] !== after[key]);
  return {
    before: Object.fromEntries(keys.map((key) => [key, before[key] ?? null])),
    after: Object.fromEntries(keys.map((key) => [key, after[key] ?? null])),
  };
}

/** A signed-in user's own account (docs/business/account.md). */
@Injectable()
export class AccountService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    private readonly mediaQueue: MediaQueueService,
  ) {}

  async get(userId: string): Promise<AccountDto> {
    const record = await this.accounts.find(userId);
    if (!record) throw accountErrors.notFound();
    return this.toDto(record);
  }

  async update(
    input: UpdateAccountDto,
    context: RequestContext,
  ): Promise<AccountDto> {
    const changes: AccountChanges = {
      ...(input.firstName !== undefined && { firstName: input.firstName }),
      ...(input.lastName !== undefined && { lastName: input.lastName }),
      ...(input.phone !== undefined && { phone: input.phone }),
    };
    return this.write(context, 'account.updated', (before) => {
      // An agent's phone is required (admin.md §3); an admin may clear theirs.
      if (changes.phone === null && before.role === UserRole.AGENT) {
        throw accountErrors.phoneRequired();
      }
      return changes;
    });
  }

  /** A signed direct upload into the user's own avatar folder (storage.md). */
  createAvatarUpload(userId: string): UploadTicket {
    return this.storage.createImageUpload(avatarFolder(userId));
  }

  /**
   * Sets the uploaded photo after checking the real file. A refused file and
   * the replaced photo are removed from storage by the media queue.
   */
  async confirmAvatar(
    storageKey: string,
    context: RequestContext,
  ): Promise<AccountDto> {
    if (!this.storage.isInFolder(storageKey, avatarFolder(context.actorId))) {
      throw storageErrors.uploadNotFound();
    }
    // The provider call happens outside the transaction (scalability §7).
    const asset = await this.storage.findAsset(storageKey);
    if (!asset) throw storageErrors.uploadNotFound();
    const problem = findUploadedImageProblem(asset, MAX_AVATAR_BYTES);
    if (problem) {
      await this.discard(storageKey, context);
      throw problem;
    }
    let replaced: string | null = null;
    const result = await this.write(
      context,
      'account.avatar_changed',
      (before) => {
        // Confirmed twice (retry, double click): nothing changes.
        if (before.avatarStorageKey === storageKey) return {};
        replaced = before.avatarStorageKey;
        return { avatarStorageKey: storageKey };
      },
    );
    await this.discard(replaced, context);
    return result;
  }

  async removeAvatar(context: RequestContext): Promise<AccountDto> {
    let removed: string | null = null;
    const result = await this.write(
      context,
      'account.avatar_removed',
      (before) => {
        removed = before.avatarStorageKey;
        return before.avatarStorageKey ? { avatarStorageKey: null } : {};
      },
    );
    await this.discard(removed, context);
    return result;
  }

  /** Locked row → changes → audit (when anything changed), in one transaction. */
  private async write(
    context: RequestContext,
    action: string,
    decide: (before: AccountRecord) => AccountChanges,
  ): Promise<AccountDto> {
    const record = await this.transactions.run(async (tx) => {
      const before = await this.accounts.lock(context.actorId, tx);
      if (!before) throw accountErrors.notFound();
      const changes = decide(before);
      if (Object.keys(changes).length === 0) return before;
      await this.accounts.update(context.actorId, changes, tx);
      const after = await this.accounts.find(context.actorId, tx);
      if (!after) throw accountErrors.notFound();
      const diff = changedOnly(snapshot(before), snapshot(after));
      if (Object.keys(diff.after).length > 0) {
        await this.audit.record(
          context,
          { action, entityType: 'User', entityId: context.actorId, ...diff },
          tx,
        );
      }
      return after;
    });
    return this.toDto(record);
  }

  private async discard(
    storageKey: string | null,
    context: RequestContext,
  ): Promise<void> {
    if (!storageKey) return;
    await this.mediaQueue.enqueueAssetDeletion(storageKey, context.requestId);
  }

  private toDto(record: AccountRecord): AccountDto {
    const agent = record.role === UserRole.AGENT ? record.agentProfile : null;
    return {
      id: record.id,
      email: record.email,
      role: record.role,
      firstName: record.firstName,
      lastName: record.lastName,
      phone: record.phone,
      avatarUrl: record.avatarStorageKey
        ? this.storage.imageUrl(record.avatarStorageKey, AVATAR_WIDTH)
        : null,
      createdAt: record.createdAt.toISOString(),
      lastLoginAt: record.lastLoginAt?.toISOString() ?? null,
      agent: agent
        ? {
            licenseNumber: agent.licenseNumber,
            saleCommissionRate: agent.saleCommissionRate?.toFixed(2) ?? null,
            rentalCommissionRate:
              agent.rentalCommissionRate?.toFixed(2) ?? null,
          }
        : null,
    };
  }
}
