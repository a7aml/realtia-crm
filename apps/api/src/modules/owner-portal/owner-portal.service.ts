import { HttpStatus, Injectable } from '@nestjs/common';
import type { DocumentType } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { DOCUMENT_URL_TTL_SECONDS } from '../../common/storage/storage.constants.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  DocumentsService,
  type UploadedFile,
} from '../documents/documents.service.js';
import { PropertyImageUrls } from '../properties/property-image-urls.js';
import type {
  OwnerDealDto,
  OwnerHomeDto,
  OwnerMeDto,
  OwnerPropertyCardDto,
  OwnerPropertyDto,
  OwnerViewingDto,
} from './dto/owner-portal.dto.js';
import {
  type OwnerPropertyRow,
  OwnerPortalRepository,
  type OwnerRow,
  type OwnerViewingRow,
} from './owner-portal.repository.js';

const AVATAR_WIDTH = 256;
const NEXT_VIEWINGS_ON_HOME = 3;
const ENDING_WITHIN_DAYS = 60;
const OPEN_VIEWINGS = ['REQUESTED', 'CONFIRMED'];

/** Owner portal error codes. Documented in docs/errors.md. */
export enum OwnerPortalErrorCode {
  NOT_LINKED = 'OWNER_PORTAL_NOT_LINKED',
  PROPERTY_NOT_FOUND = 'OWNER_PORTAL_PROPERTY_NOT_FOUND',
  DEAL_NOT_FOUND = 'OWNER_PORTAL_DEAL_NOT_FOUND',
  NO_CONTRACT_DOCUMENT = 'OWNER_PORTAL_NO_CONTRACT_DOCUMENT',
}

export const ownerPortalErrors = {
  notLinked: () =>
    new AppException({
      code: OwnerPortalErrorCode.NOT_LINKED,
      status: HttpStatus.NOT_FOUND,
      message: 'Your account is not linked yet. Your agent will link it.',
    }),
  propertyNotFound: () =>
    new AppException({
      code: OwnerPortalErrorCode.PROPERTY_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Property not found.',
    }),
  dealNotFound: () =>
    new AppException({
      code: OwnerPortalErrorCode.DEAL_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Deal not found.',
    }),
  noContractDocument: () =>
    new AppException({
      code: OwnerPortalErrorCode.NO_CONTRACT_DOCUMENT,
      status: HttpStatus.NOT_FOUND,
      message: 'There is no signed contract to download yet.',
    }),
};

const money = (amount: { toString(): string }, currency: string) => ({
  amount: amount.toString(),
  currency,
});

/** The owner portal (docs/business/owner-portal.md). Read only, but files. */
@Injectable()
export class OwnerPortalService {
  constructor(
    private readonly portal: OwnerPortalRepository,
    private readonly images: PropertyImageUrls,
    private readonly storage: StorageService,
    private readonly documentsService: DocumentsService,
    private readonly audit: AuditService,
  ) {}

  async me(user: AuthUser): Promise<OwnerMeDto> {
    return this.meOf(await this.ownerOf(user));
  }

  async home(user: AuthUser): Promise<OwnerHomeDto> {
    const owner = await this.ownerOf(user);
    const [me, properties, viewings, offers, ending, unreadMessages] =
      await Promise.all([
        this.meOf(owner),
        this.portal.properties(owner.id),
        this.portal.viewings(owner.id),
        this.portal.pendingOffers(owner.id),
        this.portal.endingContracts(owner.id, ENDING_WITHIN_DAYS),
        this.portal.unreadMessages(owner.id, user.id),
      ]);
    const now = Date.now();
    return {
      me,
      properties: properties.map((row) => this.toCard(row)),
      nextViewings: viewings
        .filter(
          (row) =>
            OPEN_VIEWINGS.includes(row.status) &&
            row.scheduledAt.getTime() >= now,
        )
        .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime())
        .slice(0, NEXT_VIEWINGS_ON_HOME)
        .map(toViewing),
      pendingOffers: offers.map((row) => ({
        dealId: row.dealId,
        propertyId: row.propertyId,
        propertyTitle: row.propertyTitle,
        madeBy: row.madeBy,
        dealType: row.dealType,
        amount: money(row.amount, row.currency),
        expiresAt: row.expiresAt?.toISOString() ?? null,
      })),
      endingContracts: ending.map((row) => ({
        ...row,
        endDate: row.endDate.toISOString(),
      })),
      unreadMessages,
    };
  }

  async properties(user: AuthUser): Promise<OwnerPropertyCardDto[]> {
    const owner = await this.ownerOf(user);
    return (await this.portal.properties(owner.id)).map((row) =>
      this.toCard(row),
    );
  }

  /** §2: viewings, deals with offers, contracts; never client or money owed. */
  async property(user: AuthUser, id: string): Promise<OwnerPropertyDto> {
    const owner = await this.ownerOf(user);
    const row = await this.portal.property(owner.id, id);
    if (!row) throw ownerPortalErrors.propertyNotFound();
    const [photos, viewings, deals, agent] = await Promise.all([
      this.portal.photos(id),
      this.portal.viewings(owner.id, id),
      this.portal.deals(id),
      row.agentId ? this.portal.agent(row.agentId) : null,
    ]);
    return {
      ...this.toCard(row),
      description: row.description,
      postalCode: row.postalCode,
      yearBuilt: row.yearBuilt,
      photos: photos.map((photo) =>
        this.images.for(photo.storageKey, photo.url),
      ),
      agent:
        agent && agent.active
          ? {
              name: `${agent.firstName} ${agent.lastName}`,
              email: agent.email,
              phone: agent.phone,
              avatarUrl: this.avatar(agent.avatarStorageKey),
            }
          : null,
      viewings: viewings.map(toViewing),
      deals: await this.dealsOf(deals),
    };
  }

  async viewings(user: AuthUser): Promise<OwnerViewingDto[]> {
    const owner = await this.ownerOf(user);
    return (await this.portal.viewings(owner.id)).map(toViewing);
  }

  /** The signed contract PDF: a 5-minute link, audited (contracts.md §4). */
  async contractDocument(
    user: AuthUser,
    dealId: string,
    context: RequestContext,
  ): Promise<{ url: string; expiresAt: string }> {
    const owner = await this.ownerOf(user);
    if (!(await this.portal.ownsDeal(owner.id, dealId))) {
      throw ownerPortalErrors.dealNotFound();
    }
    const [contract] = await this.portal.contracts([dealId]);
    const document = contract?.document;
    if (!contract || !document || document.deletedAt) {
      throw ownerPortalErrors.noContractDocument();
    }
    const url = this.storage.privateDocumentUrl(
      document.storageKey,
      DOCUMENT_URL_TTL_SECONDS,
    );
    await this.audit.record(context, {
      action: 'contract.document_link_issued',
      entityType: 'Document',
      entityId: document.id,
      after: { dealId, contractId: contract.id, by: 'owner' },
    });
    return {
      url,
      expiresAt: new Date(
        Date.now() + DOCUMENT_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }

  async documents(user: AuthUser) {
    const owner = await this.ownerOf(user);
    return this.documentsService.listForOwner(owner.id, user.id);
  }

  async downloadDocument(user: AuthUser, id: string, context: RequestContext) {
    const owner = await this.ownerOf(user);
    return this.documentsService.downloadForOwner(owner.id, id, context);
  }

  /** §3: to their own record, or to one of their live properties. */
  async uploadDocument(
    user: AuthUser,
    input: { type: DocumentType; propertyId?: string },
    file: UploadedFile | undefined,
    context: RequestContext,
  ) {
    const owner = await this.ownerOf(user);
    if (
      input.propertyId &&
      !(await this.portal.property(owner.id, input.propertyId))
    ) {
      throw ownerPortalErrors.propertyNotFound();
    }
    return this.documentsService.uploadForOwner(
      {
        id: owner.id,
        userId: user.id,
        name: `${owner.firstName} ${owner.lastName}`,
      },
      input.propertyId
        ? { recordType: 'PROPERTY', recordId: input.propertyId }
        : { recordType: 'OWNER', recordId: owner.id },
      input.type,
      file,
      context,
    );
  }

  // ── Helpers ─────────────────────────────────────────────────────────

  private async ownerOf(user: AuthUser): Promise<OwnerRow> {
    const owner = await this.portal.ownerOf(user.id);
    if (!owner) throw ownerPortalErrors.notLinked();
    return owner;
  }

  private async meOf(owner: OwnerRow): Promise<OwnerMeDto> {
    const agent = owner.assignedAgentId
      ? await this.portal.agent(owner.assignedAgentId)
      : null;
    return {
      ownerId: owner.id,
      firstName: owner.firstName,
      lastName: owner.lastName,
      agent:
        agent && agent.active
          ? {
              name: `${agent.firstName} ${agent.lastName}`,
              email: agent.email,
              phone: agent.phone,
              avatarUrl: this.avatar(agent.avatarStorageKey),
            }
          : null,
    };
  }

  private async dealsOf(
    deals: { id: string; dealType: string; stage: string; createdAt: Date }[],
  ): Promise<OwnerDealDto[]> {
    if (deals.length === 0) return [];
    const ids = deals.map((deal) => deal.id);
    const [offers, contracts] = await Promise.all([
      this.portal.offers(ids),
      this.portal.contracts(ids),
    ]);
    return deals.map((deal) => {
      const contract = contracts.find((row) => row.dealId === deal.id);
      return {
        id: deal.id,
        dealType: deal.dealType,
        stage: deal.stage,
        createdAt: deal.createdAt.toISOString(),
        offers: offers
          .filter((offer) => offer.dealId === deal.id)
          .map((offer) => ({
            id: offer.id,
            madeBy: offer.madeBy,
            amount: money(offer.amount, offer.currency),
            status: offer.status,
            conditions: offer.conditions,
            expiresAt: offer.expiresAt?.toISOString() ?? null,
            respondedAt: offer.respondedAt?.toISOString() ?? null,
            createdAt: offer.createdAt.toISOString(),
          })),
        contract: contract
          ? {
              type: contract.type,
              status: contract.status,
              price: money(contract.price, contract.currency),
              deposit: contract.deposit
                ? money(contract.deposit, contract.currency)
                : null,
              startDate: contract.startDate.toISOString(),
              endDate: contract.endDate?.toISOString() ?? null,
              signedAt: contract.signedAt?.toISOString() ?? null,
              hasDocument: Boolean(
                contract.document && !contract.document.deletedAt,
              ),
            }
          : null,
      };
    });
  }

  private avatar(key: string | null): string | null {
    return key ? this.storage.imageUrl(key, AVATAR_WIDTH) : null;
  }

  private toCard(row: OwnerPropertyRow): OwnerPropertyCardDto {
    return {
      id: row.id,
      title: row.title,
      listingType: row.listingType,
      propertyType: row.propertyType,
      status: row.status,
      price: money(row.price, row.currency),
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      sizeSqm: row.sizeSqm,
      addressLine: row.addressLine,
      district: row.district,
      city: row.city,
      cover:
        row.coverKey && row.coverUrl
          ? this.images.for(row.coverKey, row.coverUrl)
          : null,
      upcomingViewings: row.upcomingViewings,
      openDeals: row.openDeals,
    };
  }
}

function toViewing(row: OwnerViewingRow): OwnerViewingDto {
  return {
    id: row.id,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    status: row.status,
    propertyId: row.propertyId,
    propertyTitle: row.propertyTitle,
    agentName: `${row.agentFirstName} ${row.agentLastName}`,
  };
}
