import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type DocumentType,
  ViewingStatus,
} from '../../generated/prisma/client.js';
import { DOCUMENT_URL_TTL_SECONDS } from '../../common/storage/storage.constants.js';
import { AuditService } from '../audit/audit.service.js';
import {
  DocumentsService,
  type UploadedFile,
} from '../documents/documents.service.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { AccessService } from '../access/access.service.js';
import { LinkedRecords, recordAccess } from '../access/linked-records.js';
import { ClientsService } from '../clients/clients.service.js';
import type { ClientPreferencesDto } from '../clients/dto/client-preferences.dto.js';
import { PropertyImageUrls } from '../properties/property-image-urls.js';
import { ViewingsService } from '../viewings/viewings.service.js';
import type {
  ClientDealDto,
  ClientDealItemDto,
  ClientViewingDto,
  ListingCardDto,
  ListingDetailDto,
  ListingPageDto,
  ListListingsQueryDto,
  PortalHomeDto,
  PortalMeDto,
  SavedListingDto,
  SavedOfClientDto,
} from './dto/portal.dto.js';
import {
  type ClientViewingRow,
  type ListingCardRow,
  PortalRepository,
  type PortalClientRow,
} from './portal.repository.js';

const AVATAR_WIDTH = 256;
const MATCHES_ON_HOME = 6;
const NEXT_VIEWINGS_ON_HOME = 3;
const OPEN_VIEWINGS: string[] = [
  ViewingStatus.REQUESTED,
  ViewingStatus.CONFIRMED,
];

/** Client portal error codes. Documented in docs/errors.md. */
export enum PortalErrorCode {
  NO_RECORD = 'PORTAL_NO_CLIENT_RECORD',
  LISTING_NOT_FOUND = 'PORTAL_LISTING_NOT_FOUND',
  DEAL_NOT_FOUND = 'PORTAL_DEAL_NOT_FOUND',
  NO_CONTRACT_DOCUMENT = 'PORTAL_NO_CONTRACT_DOCUMENT',
}

export const portalErrors = {
  noRecord: () =>
    new AppException({
      code: PortalErrorCode.NO_RECORD,
      status: HttpStatus.NOT_FOUND,
      message: 'Your account is not set up yet. Contact the agency.',
    }),
  dealNotFound: () =>
    new AppException({
      code: PortalErrorCode.DEAL_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'Deal not found.',
    }),
  noContractDocument: () =>
    new AppException({
      code: PortalErrorCode.NO_CONTRACT_DOCUMENT,
      status: HttpStatus.NOT_FOUND,
      message: 'There is no signed contract to download yet.',
    }),
  listingNotFound: () =>
    new AppException({
      code: PortalErrorCode.LISTING_NOT_FOUND,
      status: HttpStatus.NOT_FOUND,
      message: 'This listing is no longer available.',
    }),
};

/**
 * "#12-03", "# 05-11A", "Unit 4", "Apt 2B": a unit is never shown in public
 * (client-portal.md §2), even if an agent typed one into the address.
 */
export function streetOnly(addressLine: string): string {
  return addressLine
    .replace(/\s*#\s*\d{1,3}\s*[-–]\s*\d{1,5}[A-Za-z]?/g, '')
    .replace(/\b(unit|apt\.?|apartment|flat)\s+[\w-]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/^[\s,]+|[\s,]+$/g, '');
}

/** The client portal (docs/business/client-portal.md), part 1. */
@Injectable()
export class PortalService {
  constructor(
    private readonly portal: PortalRepository,
    private readonly images: PropertyImageUrls,
    private readonly storage: StorageService,
    private readonly viewings: ViewingsService,
    private readonly clients: ClientsService,
    private readonly access: AccessService,
    private readonly records: LinkedRecords,
    private readonly documentsService: DocumentsService,
    private readonly audit: AuditService,
  ) {}

  // ── Public listings (§2) ────────────────────────────────────────────

  async listings(query: ListListingsQueryDto): Promise<ListingPageDto> {
    const { rows, total } = await this.portal.listings(
      {
        listingType: query.listingType ?? null,
        propertyType: query.propertyType ?? null,
        minPrice: query.minPrice ?? null,
        maxPrice: query.maxPrice ?? null,
        minBedrooms: query.minBedrooms ?? null,
        district: query.district || null,
      },
      query.sort,
      { page: query.page, pageSize: query.pageSize },
    );
    return {
      items: rows.map((row) => this.toCard(row)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  districts(): Promise<string[]> {
    return this.portal.districts();
  }

  async listing(id: string): Promise<ListingDetailDto> {
    const row = await this.portal.listing(id);
    if (!row) throw portalErrors.listingNotFound();
    const photos = await this.portal.listingPhotos(id);
    return {
      ...this.toCard(row),
      description: row.description,
      features: row.features,
      yearBuilt: row.yearBuilt,
      photos: photos.map((photo) =>
        this.images.for(photo.storageKey, photo.url),
      ),
    };
  }

  // ── The signed-in client (§2–3) ─────────────────────────────────────

  async me(user: AuthUser): Promise<PortalMeDto> {
    return this.meOf(await this.clientOf(user));
  }

  async home(user: AuthUser): Promise<PortalHomeDto> {
    const client = await this.clientOf(user);
    const [me, viewings, deals, unreadMessages, savedIds, preferences] =
      await Promise.all([
        this.meOf(client),
        this.portal.clientViewings(client.id),
        this.portal.openDeals(client.id),
        this.portal.unreadMessages(client.id, user.id),
        this.portal.savedIds(client.id),
        this.clients.preferencesOf(client.id),
      ]);
    const now = new Date();
    const nextViewings = viewings
      .filter(
        (row) =>
          OPEN_VIEWINGS.includes(row.status) &&
          row.scheduledAt.getTime() >= now.getTime(),
      )
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime())
      .slice(0, NEXT_VIEWINGS_ON_HOME);
    const matches = preferences
      ? await this.portal.matches(preferences, savedIds, MATCHES_ON_HOME)
      : [];
    return {
      me,
      nextViewings: nextViewings.map((row) => this.toViewing(row, now)),
      deals,
      unreadMessages,
      savedCount: savedIds.length,
      matches: matches.map((row) => this.toCard(row)),
      hasPreferences: preferences !== null,
    };
  }

  async saved(user: AuthUser): Promise<SavedListingDto[]> {
    const client = await this.clientOf(user);
    const rows = await this.portal.saved(client.id);
    return rows.map((row) => ({
      ...this.toCard(row),
      savedAt: row.savedAt.toISOString(),
    }));
  }

  async savedIds(user: AuthUser): Promise<string[]> {
    return this.portal.savedIds((await this.clientOf(user)).id);
  }

  /** Only available listings can be saved; saving twice is harmless. */
  async save(user: AuthUser, propertyId: string): Promise<void> {
    const client = await this.clientOf(user);
    if (!(await this.portal.isPublic(propertyId))) {
      throw portalErrors.listingNotFound();
    }
    await this.portal.save(client.id, propertyId);
  }

  async unsave(user: AuthUser, propertyId: string): Promise<void> {
    await this.portal.unsave((await this.clientOf(user)).id, propertyId);
  }

  async preferences(user: AuthUser) {
    const client = await this.clientOf(user);
    return { preferences: await this.clients.preferencesOf(client.id) };
  }

  async savePreferences(
    user: AuthUser,
    input: ClientPreferencesDto,
    context: RequestContext,
  ) {
    const client = await this.clientOf(user);
    return {
      preferences: await this.clients.savePreferencesForClient(
        client.id,
        input,
        context,
      ),
    };
  }

  async viewingsOf(user: AuthUser): Promise<ClientViewingDto[]> {
    const client = await this.clientOf(user);
    const now = new Date();
    return (await this.portal.clientViewings(client.id)).map((row) =>
      this.toViewing(row, now),
    );
  }

  /** §3: only an available listing can be asked for. */
  async requestViewing(
    user: AuthUser,
    input: { propertyId: string; scheduledAt: Date },
    context: RequestContext,
  ): Promise<ClientViewingDto> {
    const client = await this.clientOf(user);
    if (!(await this.portal.isPublic(input.propertyId))) {
      throw portalErrors.listingNotFound();
    }
    const created = await this.viewings.requestByClient(
      client.id,
      input,
      context,
    );
    return this.viewingById(client.id, created.id);
  }

  async cancelViewing(
    user: AuthUser,
    id: string,
    reason: string,
    context: RequestContext,
  ): Promise<ClientViewingDto> {
    const client = await this.clientOf(user);
    await this.viewings.cancelByClient(client.id, id, reason, context);
    return this.viewingById(client.id, id);
  }

  // ── Part 2: deals, contracts, documents (§2–3) ──────────────────────

  async deals(user: AuthUser): Promise<ClientDealItemDto[]> {
    const client = await this.clientOf(user);
    return (await this.portal.clientDeals(client.id)).map((row) => ({
      ...row,
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  /** Read only: offers and the contract; never commission or notes. */
  async deal(user: AuthUser, dealId: string): Promise<ClientDealDto> {
    const client = await this.clientOf(user);
    const row = await this.portal.clientDeal(client.id, dealId);
    if (!row) throw portalErrors.dealNotFound();
    const [offers, contract] = await Promise.all([
      this.portal.dealOffers(dealId),
      this.portal.dealContract(dealId),
    ]);
    const money = (amount: { toString(): string }, currency: string) => ({
      amount: amount.toString(),
      currency,
    });
    return {
      id: row.id,
      stage: row.stage,
      dealType: row.dealType,
      updatedAt: row.updatedAt.toISOString(),
      propertyId: row.propertyId,
      propertyTitle: row.propertyTitle,
      propertyDistrict: row.propertyDistrict,
      listingPrice: { amount: row.propertyPrice, currency: row.currency },
      agentName: `${row.agentFirstName} ${row.agentLastName}`,
      offers: offers.map((offer) => ({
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
  }

  /** The signed contract PDF: a 5-minute link, audited (contracts.md §4). */
  async contractDocument(
    user: AuthUser,
    dealId: string,
    context: RequestContext,
  ): Promise<{ url: string; expiresAt: string }> {
    const client = await this.clientOf(user);
    if (!(await this.portal.clientDeal(client.id, dealId))) {
      throw portalErrors.dealNotFound();
    }
    const contract = await this.portal.dealContract(dealId);
    const document = contract?.document;
    if (!contract || !document || document.deletedAt) {
      throw portalErrors.noContractDocument();
    }
    const url = this.storage.privateDocumentUrl(
      document.storageKey,
      DOCUMENT_URL_TTL_SECONDS,
    );
    await this.audit.record(context, {
      action: 'contract.document_link_issued',
      entityType: 'Document',
      entityId: document.id,
      after: { dealId, contractId: contract.id, by: 'client' },
    });
    return {
      url,
      expiresAt: new Date(
        Date.now() + DOCUMENT_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }

  async documents(user: AuthUser) {
    return this.documentsService.listForClient((await this.clientOf(user)).id);
  }

  async downloadDocument(user: AuthUser, id: string, context: RequestContext) {
    return this.documentsService.downloadForClient(
      (await this.clientOf(user)).id,
      id,
      context,
    );
  }

  async uploadDocument(
    user: AuthUser,
    type: DocumentType,
    file: UploadedFile | undefined,
    context: RequestContext,
  ) {
    return this.documentsService.uploadForClient(
      (await this.clientOf(user)).id,
      type,
      file,
      context,
    );
  }

  // ── The agent's side ────────────────────────────────────────────────

  /** client-portal.md decisions: the agent sees a client's saved listings. */
  async savedOfClient(
    user: AuthUser,
    clientId: string,
  ): Promise<SavedOfClientDto[]> {
    const scope = await this.access.scopeFor(user);
    const record = await this.records.find('CLIENT', clientId);
    if (
      !record ||
      record.deleted ||
      !recordAccess.owns(scope, record.agentProfileId)
    ) {
      throw new AppException({
        code: 'CLIENT_NOT_FOUND',
        status: HttpStatus.NOT_FOUND,
        message: 'Client not found.',
      });
    }
    return (await this.portal.savedOfClient(clientId)).map((row) => ({
      ...row,
      savedAt: row.savedAt.toISOString(),
    }));
  }

  // ── Helpers ─────────────────────────────────────────────────────────

  private async clientOf(user: AuthUser): Promise<PortalClientRow> {
    const client = await this.portal.clientOf(user.id);
    if (!client) throw portalErrors.noRecord();
    return client;
  }

  private async meOf(client: PortalClientRow): Promise<PortalMeDto> {
    const agent = client.assignedAgentId
      ? await this.portal.agent(client.assignedAgentId)
      : null;
    return {
      clientId: client.id,
      firstName: client.firstName,
      lastName: client.lastName,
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

  private async viewingById(
    clientId: string,
    id: string,
  ): Promise<ClientViewingDto> {
    const rows = await this.portal.clientViewings(clientId);
    const row = rows.find((viewing) => viewing.id === id);
    if (!row) throw portalErrors.listingNotFound();
    return this.toViewing(row, new Date());
  }

  private avatar(key: string | null): string | null {
    return key ? this.storage.imageUrl(key, AVATAR_WIDTH) : null;
  }

  private toCard(row: ListingCardRow): ListingCardDto {
    return {
      id: row.id,
      title: row.title,
      listingType: row.listingType,
      propertyType: row.propertyType,
      available: row.status === 'AVAILABLE',
      price: { amount: row.price, currency: row.currency },
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      sizeSqm: row.sizeSqm,
      district: row.district,
      city: row.city,
      street: streetOnly(row.addressLine),
      cover:
        row.coverKey && row.coverUrl
          ? this.images.for(row.coverKey, row.coverUrl)
          : null,
      agent: row.agentFirstName
        ? {
            name: `${row.agentFirstName} ${row.agentLastName ?? ''}`.trim(),
            avatarUrl: this.avatar(row.agentAvatarKey),
          }
        : null,
    };
  }

  private toViewing(row: ClientViewingRow, now: Date): ClientViewingDto {
    return {
      id: row.id,
      scheduledAt: row.scheduledAt.toISOString(),
      durationMinutes: row.durationMinutes,
      status: row.status,
      cancelReason: row.cancelReason,
      propertyId: row.propertyId,
      propertyTitle: row.propertyTitle,
      propertyDistrict: row.propertyDistrict,
      agentName: `${row.agentFirstName} ${row.agentLastName}`,
      canCancel:
        OPEN_VIEWINGS.includes(row.status) &&
        row.scheduledAt.getTime() > now.getTime(),
    };
  }
}
