import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import {
  ContractStatus,
  NotificationType,
} from '../../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { DOCUMENT_URL_TTL_SECONDS } from '../../common/storage/storage.constants.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { assertPdfDocument } from '../../common/storage/uploaded-document.check.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { DealAccess, type DealWork } from '../deals/deal-access.service.js';
import { DealClosing } from '../deals/deal-closing.service.js';
import { DealEvents } from '../deals/deal-events.service.js';
import { dealsPolicy } from '../deals/deals.policy.js';
import { DealsRepository } from '../deals/deals.repository.js';
import { DealsService } from '../deals/deals.service.js';
import type { DealDetailDto } from '../deals/dto/deal-responses.dto.js';
import type {
  ChangeContractStatusDto,
  CreateContractDto,
  UpdateContractDto,
} from './dto/contract-input.dto.js';
import { contractErrors } from './contracts.errors.js';
import { contractsPolicy } from './contracts.policy.js';
import {
  ContractsRepository,
  isContractClash,
} from './contracts.repository.js';
import type { ContractRow } from './contracts.types.js';

const ENTITY = 'Contract';

/** client-portal.md §4: the contract moves the client hears of. */
const CLIENT_CONTRACT_WORDS: Partial<Record<ContractStatus, string>> = {
  SIGNED: 'signed',
  ACTIVE: 'activated',
  COMPLETED: 'completed',
  TERMINATED: 'terminated',
  EXPIRED: 'ended',
};

export interface UploadedFile {
  buffer: Buffer;
  size: number;
  originalname: string;
}

export interface DocumentLink {
  url: string;
  expiresAt: string;
}

function snapshot(contract: ContractRow) {
  return {
    dealId: contract.dealId,
    type: contract.type,
    status: contract.status,
    price: contract.price,
    currency: contract.currency,
    deposit: contract.deposit,
    startDate: contract.startDate.toISOString(),
    endDate: contract.endDate?.toISOString() ?? null,
    signedAt: contract.signedAt?.toISOString() ?? null,
    documentId: contract.documentId,
    terminationReason: contract.terminationReason,
  };
}

/** Keeps a safe, short display name for a stored file. */
function fileNameOf(original: string): string {
  const cleaned = original.replace(/[^\w .()-]/g, '_').trim();
  const name = cleaned.toLowerCase().endsWith('.pdf')
    ? cleaned
    : `${cleaned}.pdf`;
  return name.slice(-120) || 'contract.pdf';
}

/**
 * Contracts (docs/business/contracts.md), written by the deal agent. Every
 * write locks listing → deal → contract and answers with the updated deal.
 * Signing wins the deal with all its side effects (deals.md §4).
 */
@Injectable()
export class ContractsService {
  private readonly logger = new Logger(ContractsService.name);

  constructor(
    private readonly contracts: ContractsRepository,
    private readonly dealAccess: DealAccess,
    private readonly deals: DealsService,
    private readonly dealRows: DealsRepository,
    private readonly events: DealEvents,
    private readonly closing: DealClosing,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** §2: needs an accepted offer and no contract; the deal moves to CONTRACT. */
  create(
    user: AuthUser,
    dealId: string,
    input: CreateContractDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (deal, _property, tx) => {
      const accepted = await this.contracts.acceptedOfferAmount(dealId, tx);
      contractsPolicy.assertCanCreate({
        stage: deal.stage,
        hasAcceptedOffer: accepted !== null,
        hasContract: (await this.contracts.findByDeal(dealId, tx)) !== null,
      });
      contractsPolicy.assertTypeMatches(input.type, deal.dealType);
      contractsPolicy.assertCurrency(
        input.currency ?? deal.currency,
        deal.currency,
      );
      const endDate = input.endDate ?? null;
      contractsPolicy.assertDates(input.type, input.startDate, endDate);
      try {
        await this.contracts.create(
          {
            dealId,
            type: input.type,
            price: input.price ?? accepted ?? '0',
            currency: deal.currency,
            deposit: input.deposit ?? null,
            startDate: input.startDate,
            endDate,
            terms: input.terms ?? null,
          },
          tx,
        );
      } catch (error) {
        if (isContractClash(error)) throw contractErrors.exists();
        throw error;
      }
      await this.record(context, 'contract.created', dealId, null, tx);
      await this.events.apply(deal, 'CONTRACT_CREATED', context, tx);
    });
  }

  /** §3: drafts only. */
  update(
    user: AuthUser,
    dealId: string,
    input: UpdateContractDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (_deal, _property, tx) => {
      const before = await this.lockContract(dealId, tx);
      contractsPolicy.assertDraft(before.status);
      const startDate = input.startDate ?? before.startDate;
      const endDate =
        input.endDate === undefined ? before.endDate : input.endDate;
      contractsPolicy.assertDates(before.type, startDate, endDate);
      await this.contracts.update(
        before.id,
        {
          ...(input.price !== undefined && { price: input.price }),
          ...(input.deposit !== undefined && { deposit: input.deposit }),
          ...(input.terms !== undefined && { terms: input.terms }),
          startDate,
          endDate,
        },
        tx,
      );
      await this.record(context, 'contract.updated', dealId, before, tx);
    });
  }

  /** §3: only a draft is deleted; the deal stays at CONTRACT. */
  async remove(
    user: AuthUser,
    dealId: string,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    let documentKey: string | null = null;
    const result = await this.write(user, dealId, async (_deal, _p, tx) => {
      const before = await this.lockContract(dealId, tx);
      contractsPolicy.assertDraft(before.status);
      documentKey = before.documentKey;
      await this.dealRows.deleteContract(before.id, tx);
      await this.audit.record(
        context,
        {
          action: 'contract.deleted',
          entityType: ENTITY,
          entityId: before.id,
          before: snapshot(before),
          after: null,
        },
        tx,
      );
    });
    await this.forget(documentKey);
    return result;
  }

  /**
   * §3: the agent's moves. SIGNED needs the PDF and the signing date, and
   * wins the deal in the same transaction (deals.md §4, commissions.md).
   */
  changeStatus(
    user: AuthUser,
    dealId: string,
    input: ChangeContractStatusDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (deal, property, tx) => {
      const before = await this.lockContract(dealId, tx);
      const signedAt = input.signedAt ?? null;
      const terminationReason = input.terminationReason ?? null;
      contractsPolicy.assertAgentMove(
        before,
        input.status,
        { signedAt, terminationReason },
        deal.stage,
        new Date(),
      );
      await this.contracts.setStatus(
        before.id,
        {
          status: input.status,
          ...(input.status === ContractStatus.SIGNED && signedAt
            ? { signedAt }
            : {}),
          ...(input.status === ContractStatus.TERMINATED && terminationReason
            ? { terminationReason }
            : {}),
        },
        tx,
      );
      await this.record(context, 'contract.status_changed', dealId, before, tx);
      const words = CLIENT_CONTRACT_WORDS[input.status];
      if (words) {
        await this.notifications.notifyDealClient(tx, {
          dealId,
          actorId: context.actorId,
          type: NotificationType.CONTRACT_UPDATED,
          title: (title) => `Your contract for ${title} was ${words}`,
        });
        await this.notifications.notifyDealOwner(tx, {
          dealId,
          actorId: context.actorId,
          type: NotificationType.CONTRACT_UPDATED,
          title: (title) => `The contract for ${title} was ${words}`,
        });
      }
      if (input.status === ContractStatus.SIGNED) {
        await this.closing.win(deal, property, before.price, context, tx);
      }
    });
  }

  /**
   * §4: the signed PDF, checked from its bytes, stored privately. The file
   * goes to storage outside the transaction; if the save then fails, the
   * stored file is removed again.
   */
  async uploadDocument(
    user: AuthUser,
    dealId: string,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    if (!file) throw contractErrors.documentMissing();
    assertPdfDocument(file);
    // Who may write, and whether the contract takes a PDF, before uploading.
    const { scope, row } = await this.dealAccess.readable(user, dealId);
    dealsPolicy.writerAgentId(scope);
    dealsPolicy.assertDealAgent(
      dealsPolicy.accessOf(scope, row.agentProfileId),
    );
    const current = await this.contracts.findByDeal(dealId, this.prisma);
    if (!current) throw contractErrors.notFound();
    contractsPolicy.assertTakesDocument(current.status);

    const stored = await this.storage.uploadPrivateDocument(
      `contracts/${dealId}`,
      file.buffer,
    );
    let replacedKey: string | null = null;
    try {
      const result = await this.write(user, dealId, async (_d, _p, tx) => {
        const before = await this.lockContract(dealId, tx);
        contractsPolicy.assertTakesDocument(before.status);
        replacedKey = await this.contracts.attachDocument(
          before,
          {
            fileName: fileNameOf(file.originalname),
            sizeBytes: stored.bytes,
            storageKey: stored.storageKey,
            uploadedById: context.actorId,
          },
          tx,
        );
        await this.record(
          context,
          'contract.document_uploaded',
          dealId,
          before,
          tx,
        );
      });
      await this.forget(replacedKey);
      return result;
    } catch (error) {
      await this.forget(stored.storageKey);
      throw error;
    }
  }

  /**
   * §4: a 5-minute signed link, for the deal agent or an admin only. Each
   * link handed out is audited.
   */
  async documentLink(
    user: AuthUser,
    dealId: string,
    context: RequestContext,
  ): Promise<DocumentLink> {
    const { scope, row } = await this.dealAccess.readable(user, dealId);
    const access = dealsPolicy.accessOf(scope, row.agentProfileId);
    if (!contractsPolicy.canDownload(access)) throw new ForbiddenException();
    const contract = await this.contracts.findByDeal(dealId, this.prisma);
    if (!contract?.documentKey || !contract.documentId) {
      throw contractErrors.documentMissing();
    }
    const url = this.storage.privateDocumentUrl(
      contract.documentKey,
      DOCUMENT_URL_TTL_SECONDS,
    );
    await this.audit.record(context, {
      action: 'contract.document_link_issued',
      entityType: 'Document',
      entityId: contract.documentId,
      after: { dealId, contractId: contract.id },
    });
    return {
      url,
      expiresAt: new Date(
        Date.now() + DOCUMENT_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }

  private async lockContract(
    dealId: string,
    tx: DbClient,
  ): Promise<ContractRow> {
    const contract = await this.contracts.lockByDeal(dealId, tx);
    if (!contract) throw contractErrors.notFound();
    return contract;
  }

  private async write(
    user: AuthUser,
    dealId: string,
    work: DealWork<void>,
  ): Promise<DealDetailDto> {
    const { agentProfileId } = await this.dealAccess.asDealAgent(
      user,
      dealId,
      work,
    );
    return this.deals.detailForAgent(agentProfileId, dealId);
  }

  private async record(
    context: RequestContext,
    action: string,
    dealId: string,
    before: ContractRow | null,
    tx: DbClient,
  ): Promise<void> {
    const after = await this.contracts.findByDeal(dealId, tx);
    const entityId = after?.id ?? before?.id;
    if (!entityId) return;
    await this.audit.record(
      context,
      {
        action,
        entityType: ENTITY,
        entityId,
        before: before ? snapshot(before) : null,
        after: after ? snapshot(after) : null,
      },
      tx,
    );
  }

  /** Removes a stored file no record points to; a failure only leaves it. */
  private async forget(storageKey: string | null): Promise<void> {
    if (!storageKey) return;
    try {
      await this.storage.deletePrivateDocument(storageKey);
    } catch (error) {
      this.logger.warn(
        { storageKey, error: (error as Error).message },
        'Private document left in storage',
      );
    }
  }
}
