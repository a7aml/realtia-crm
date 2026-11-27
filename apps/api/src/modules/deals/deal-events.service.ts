import { Injectable } from '@nestjs/common';
import { PropertyStatus } from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { ViewableProperty } from '../properties/properties.types.js';
import { automaticTarget, type DealEvent } from './deal-stage.machine.js';
import { toAuditSnapshot } from './deals.mapper.js';
import { DealsRepository } from './deals.repository.js';
import type { DealCore, StageChange } from './deals.types.js';

const ENTITY = 'Deal';

/**
 * Domain events of the pipeline (deals.md §3, §4). Viewings, offers and
 * contracts call these inside their own transaction, so an automatic move
 * and its history row commit (or roll back) with the action that caused it.
 * Lock order everywhere: property → client → deal.
 */
@Injectable()
export class DealEvents {
  constructor(
    private readonly deals: DealsRepository,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
  ) {}

  /**
   * A viewing was booked: it is linked to the client's open deal on the
   * listing, and a NEW deal moves to VIEWING. The caller holds the listing
   * and client locks.
   */
  async viewingCreated(
    viewing: { id: string; clientId: string; propertyId: string },
    context: RequestContext,
    tx: DbClient,
  ): Promise<void> {
    const dealId = await this.deals.findOpenId(
      viewing.clientId,
      viewing.propertyId,
      tx,
    );
    if (!dealId) return;
    await this.deals.linkViewing(viewing.id, dealId, tx);
    const deal = await this.deals.lock(dealId, tx);
    await this.apply(deal, 'VIEWING_CREATED', context, tx);
  }

  /**
   * Moves a locked deal as `event` says (never backwards); true when it
   * moved. Used by offers and contracts too.
   */
  async apply(
    deal: DealCore,
    event: DealEvent,
    context: RequestContext,
    tx: DbClient,
  ): Promise<boolean> {
    const to = automaticTarget(deal.stage, event);
    if (!to) return false;
    await this.move(
      deal,
      { stage: to, note: null },
      `deal.moved_by_${event.toLowerCase()}`,
      context,
      tx,
    );
    return true;
  }

  /** Moves the stage, writes the history row and the audit row. */
  async move(
    deal: DealCore,
    change: Omit<StageChange, 'from' | 'changedById'>,
    action: string,
    context: RequestContext,
    tx: DbClient,
  ): Promise<void> {
    const before = await this.deals.findById(deal.id, tx);
    await this.deals.changeStage(
      deal.id,
      { ...change, from: deal.stage, changedById: context.actorId },
      tx,
    );
    const after = await this.deals.findById(deal.id, tx);
    deal.stage = after.stage;
    deal.version = after.version;
    await this.record(context, action, deal.id, before, after, tx);
  }

  /**
   * §4: when a deal no longer holds an accepted offer (lost, or a back-step
   * withdrew it), the listing goes back to AVAILABLE unless another deal on
   * it has an accepted offer. The caller holds the listing lock.
   */
  async releaseListing(
    property: ViewableProperty,
    dealId: string,
    context: RequestContext,
    tx: DbClient,
  ): Promise<void> {
    if (property.status !== PropertyStatus.UNDER_OFFER) return;
    if (await this.deals.otherHasAcceptedOffer(property.id, dealId, tx)) return;
    await this.properties.applyDealStatus(
      property,
      PropertyStatus.AVAILABLE,
      context,
      tx,
    );
  }

  record(
    context: RequestContext,
    action: string,
    id: string,
    before: Parameters<typeof toAuditSnapshot>[0] | null,
    after: Parameters<typeof toAuditSnapshot>[0] | null,
    tx: DbClient,
  ): Promise<void> {
    return this.audit.record(
      context,
      {
        action,
        entityType: ENTITY,
        entityId: id,
        before: before ? toAuditSnapshot(before) : null,
        after: after ? toAuditSnapshot(after) : null,
      },
      tx,
    );
  }
}
