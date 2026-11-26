import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import type { RecordScope } from '../access/record-scope.js';
import { AuditService } from '../audit/audit.service.js';
import type { PropertyDetailDto } from './dto/property-responses.dto.js';
import { PropertyImageUrls } from './property-image-urls.js';
import { propertyErrors } from './properties.errors.js';
import { toAuditSnapshot, toDetail } from './properties.mapper.js';
import { propertiesPolicy } from './properties.policy.js';
import { PropertiesRepository } from './properties.repository.js';
import type { PropertyRecord } from './properties.types.js';
import { agentTransitions } from './property-status.machine.js';

const ENTITY = 'Property';

/** The work done on a locked listing, inside its transaction. */
export type OwnListingWork<T> = (
  property: PropertyRecord,
  tx: DbClient,
  agentProfileId: string,
) => Promise<T>;

/**
 * Shared by the listing and photo services: who may read or write a
 * listing, the locked write transaction, the audit row and the detail view.
 */
@Injectable()
export class PropertyAccess {
  constructor(
    private readonly access: AccessService,
    private readonly properties: PropertiesRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly urls: PropertyImageUrls,
  ) {}

  scopeFor(user: AuthUser): Promise<RecordScope> {
    return this.access.scopeFor(user);
  }

  async writerAgentId(user: AuthUser): Promise<string> {
    return propertiesPolicy.writerAgentId(await this.access.scopeFor(user));
  }

  /** A listing the user may read, else PROPERTY_NOT_FOUND. */
  async findReadable(scope: RecordScope, id: string): Promise<PropertyRecord> {
    const property = await this.properties.findReadable(id, scope);
    if (!property) throw propertyErrors.notFound();
    return property;
  }

  /**
   * Runs `work` on the agent's own listing, locked until the transaction
   * ends. Anyone else's listing answers PROPERTY_NOT_FOUND.
   */
  async withOwnListing<T>(
    user: AuthUser,
    id: string,
    work: OwnListingWork<T>,
  ): Promise<T> {
    const agentProfileId = await this.writerAgentId(user);
    return this.transactions.run(async (tx) => {
      const property = await this.properties.lockOwn(id, agentProfileId, tx);
      if (!property) throw propertyErrors.notFound();
      return work(property, tx, agentProfileId);
    });
  }

  /** The listing as it is now (inside the transaction), for responses. */
  reload(id: string, tx: DbClient): Promise<PropertyRecord> {
    return this.properties.findById(id, tx);
  }

  record(
    context: RequestContext,
    action: string,
    change: { id: string; before?: PropertyRecord; after?: PropertyRecord },
    tx: DbClient,
  ): Promise<void> {
    return this.audit.record(
      context,
      {
        action,
        entityType: ENTITY,
        entityId: change.id,
        before: change.before ? toAuditSnapshot(change.before) : null,
        after: change.after ? toAuditSnapshot(change.after) : null,
      },
      tx,
    );
  }

  /** The detail of the signed-in agent's own listing (after a write). */
  toOwnDetail(property: PropertyRecord): PropertyDetailDto {
    return this.toDetail(
      { kind: 'agent', agentProfileId: property.agentProfileId ?? '' },
      property,
    );
  }

  /** The detail as this viewer may see it (owner hidden on shared listings). */
  toDetail(scope: RecordScope, property: PropertyRecord): PropertyDetailDto {
    const isOwnListing =
      scope.kind === 'agent' &&
      property.agentProfileId === scope.agentProfileId;
    return toDetail(property, {
      scope,
      urls: this.urls,
      showOwner: propertiesPolicy.canSeeOwner(scope, property),
      nextStatuses: isOwnListing
        ? agentTransitions(property.status, property.listingType)
        : [],
    });
  }
}
