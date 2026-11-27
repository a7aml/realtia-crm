import { Injectable } from '@nestjs/common';
import { PropertyStatus } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type {
  AuditContext,
  RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { OwnersService } from '../owners/owners.service.js';
import type { ListPropertiesQueryDto } from './dto/list-properties-query.dto.js';
import type {
  CreatePropertyDto,
  UpdatePropertyDto,
} from './dto/property-input.dto.js';
import type {
  PropertyDetailDto,
  PropertyListResponseDto,
} from './dto/property-responses.dto.js';
import {
  type OwnListingWork,
  PropertyAccess,
} from './property-access.service.js';
import { PropertyImageUrls } from './property-image-urls.js';
import { PropertiesQueryRepository } from './properties-query.repository.js';
import { propertyErrors } from './properties.errors.js';
import { toListItem } from './properties.mapper.js';
import { propertiesPolicy } from './properties.policy.js';
import { PropertiesRepository } from './properties.repository.js';
import { canDealTransition } from './property-status.machine.js';
import type {
  PropertyFieldValues,
  PropertyRecord,
  ViewableProperty,
} from './properties.types.js';

/** Listings (docs/business/properties.md). Agents write their own. */
@Injectable()
export class PropertiesService {
  constructor(
    private readonly properties: PropertiesRepository,
    private readonly queries: PropertiesQueryRepository,
    private readonly access: PropertyAccess,
    private readonly owners: OwnersService,
    private readonly transactions: TransactionRunner,
    private readonly urls: PropertyImageUrls,
    private readonly config: AppConfigService,
  ) {}

  async list(
    user: AuthUser,
    query: ListPropertiesQueryDto,
  ): Promise<PropertyListResponseDto> {
    const scope = await this.access.scopeFor(user);
    const { rows, total } = await this.queries.list({ ...query, scope });
    return {
      items: rows.map((row) => toListItem(row, scope, this.urls)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async districts(user: AuthUser): Promise<string[]> {
    return this.queries.districts(await this.access.scopeFor(user));
  }

  async get(user: AuthUser, id: string): Promise<PropertyDetailDto> {
    const scope = await this.access.scopeFor(user);
    return this.access.toDetail(
      scope,
      await this.access.findReadable(scope, id),
    );
  }

  /** §2: a draft of the agent's own, for one of their owners. */
  async create(
    user: AuthUser,
    input: CreatePropertyDto,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    const agentId = await this.access.writerAgentId(user);
    const { ownerId, ...fields } = input;
    const created = await this.transactions.run(async (tx) => {
      await this.holdOwner(ownerId, agentId, tx);
      const id = await this.properties.create(
        { ...this.toFields(fields), ownerId, agentId },
        tx,
      );
      const property = await this.access.reload(id, tx);
      await this.access.record(
        context,
        'property.created',
        { id, after: property },
        tx,
      );
      return property;
    });
    return this.access.toOwnDetail(created);
  }

  async update(
    user: AuthUser,
    id: string,
    input: UpdatePropertyDto,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.writeOwn(user, id, async (before, tx, agentId) => {
      propertiesPolicy.assertEditable(before.status);
      if (input.ownerId && input.ownerId !== before.ownerId) {
        await this.holdOwner(input.ownerId, agentId, tx);
      }
      await this.properties.update(id, input, tx);
      const after = await this.access.reload(id, tx);
      propertiesPolicy.assertStillPublishable(after);
      await this.access.record(
        context,
        'property.updated',
        { id, before, after },
        tx,
      );
      return after;
    });
  }

  /** §3: the state machine; going AVAILABLE sets publishedAt. */
  async changeStatus(
    user: AuthUser,
    id: string,
    status: PropertyStatus,
    context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.writeOwn(user, id, async (before, tx) => {
      propertiesPolicy.assertTransition(before, status);
      const publishedAt =
        status === PropertyStatus.AVAILABLE ? new Date() : undefined;
      await this.properties.setStatus(id, status, publishedAt, tx);
      const after = await this.access.reload(id, tx);
      await this.access.record(
        context,
        'property.status_changed',
        { id, before, after },
        tx,
      );
      return after;
    });
  }

  /** §4: drafts without viewings only (soft delete; photos are kept). */
  async delete(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<void> {
    await this.access.withOwnListing(user, id, async (before, tx) => {
      propertiesPolicy.assertCanDelete(
        before.status,
        await this.properties.countViewings(id, tx),
      );
      await this.properties.softDelete(id, new Date(), tx);
      await this.access.record(context, 'property.deleted', { id, before }, tx);
    });
  }

  private async writeOwn(
    user: AuthUser,
    id: string,
    work: OwnListingWork<PropertyRecord>,
  ): Promise<PropertyDetailDto> {
    return this.access.toOwnDetail(
      await this.access.withOwnListing(user, id, work),
    );
  }

  /**
   * For viewings (viewings.md §3): the listing, locked in `tx`, when the
   * agent may book on it (own, or another agent's shared listing). Its
   * status is checked by the caller. Anything else is PROPERTY_NOT_FOUND.
   */
  async holdForViewing(
    propertyId: string,
    agentProfileId: string,
    tx: DbClient,
  ): Promise<ViewableProperty> {
    const property = await this.properties.lockViewable(
      propertyId,
      agentProfileId,
      tx,
    );
    if (!property) throw propertyErrors.notFound();
    return property;
  }

  /**
   * For deals (deals.md §2): the listing, locked, when the agent may use it
   * (own or shared). Same answer as for viewings: PROPERTY_NOT_FOUND.
   */
  holdForDeal(
    propertyId: string,
    agentProfileId: string,
    tx: DbClient,
  ): Promise<ViewableProperty> {
    return this.holdForViewing(propertyId, agentProfileId, tx);
  }

  /**
   * Locks the deal's listing (access was checked on the deal). Locking it
   * first keeps one lock order: property → client → deal.
   */
  async lockForDeal(
    propertyId: string,
    tx: DbClient,
  ): Promise<ViewableProperty> {
    const property = await this.properties.lockForDeal(propertyId, tx);
    if (!property) throw propertyErrors.notFound();
    return property;
  }

  /**
   * A status change made by a deal (deals.md §4: under offer, back to
   * available, sold or rented), audited as such. The caller holds the lock
   * from lockForDeal. Does nothing when the listing already has `to`, or
   * when the move is not one deals make (e.g. freeing a withdrawn listing).
   */
  async applyDealStatus(
    property: ViewableProperty,
    to: PropertyStatus,
    context: AuditContext,
    tx: DbClient,
  ): Promise<boolean> {
    if (property.status === to) return false;
    if (!canDealTransition(property.status, to, property.listingType)) {
      return false;
    }
    const before = await this.properties.findById(property.id, tx);
    await this.properties.setStatus(property.id, to, undefined, tx);
    const after = await this.properties.findById(property.id, tx);
    await this.access.record(
      context,
      'property.status_changed_by_deal',
      { id: property.id, before, after },
      tx,
    );
    property.status = to;
    return true;
  }

  /** The owner must be the agent's and stays so until the commit (§2). */
  private async holdOwner(
    ownerId: string,
    agentId: string,
    tx: DbClient,
  ): Promise<void> {
    if (!(await this.owners.holdOwnOwner(ownerId, agentId, tx))) {
      throw propertyErrors.ownerInvalid();
    }
  }

  /** Optional fields become null; the currency defaults to the agency's. */
  private toFields(
    input: Omit<CreatePropertyDto, 'ownerId'>,
  ): PropertyFieldValues {
    return {
      title: input.title,
      description: input.description ?? null,
      listingType: input.listingType,
      propertyType: input.propertyType,
      price: input.price,
      currency: input.currency ?? this.config.agency.currency,
      addressLine: input.addressLine,
      city: input.city,
      district: input.district ?? null,
      postalCode: input.postalCode ?? null,
      country: input.country,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      bedrooms: input.bedrooms ?? null,
      bathrooms: input.bathrooms ?? null,
      sizeSqm: input.sizeSqm ?? null,
      yearBuilt: input.yearBuilt ?? null,
      features: input.features ?? [],
    };
  }
}
