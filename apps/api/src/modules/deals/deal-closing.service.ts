import { Injectable } from '@nestjs/common';
import { DealLostReason, DealStage } from '../../generated/prisma/client.js';
import type { AuditContext } from '../../common/auth/request-context.decorator.js';
import { AgencySettingsService } from '../settings/agency-settings.service.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { ClientsService } from '../clients/clients.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { ViewableProperty } from '../properties/properties.types.js';
import { closingStatusFor } from '../properties/property-status.machine.js';
import { commissionAmount, commissionRateFor } from './commission.js';
import { DealEvents } from './deal-events.service.js';
import { DealsRepository } from './deals.repository.js';
import type { DealCore } from './deals.types.js';

const LOST_ELSEWHERE_NOTE = 'Property no longer available';

/**
 * Winning a deal (deals.md §4), all in the caller's transaction (a signed
 * contract): the deal is WON with its final value, the listing is SOLD or
 * RENTED, every other open deal on it is lost, the client is closed when
 * they have no other open deal, and the commission is created
 * (commissions.md). The caller holds the listing and deal locks.
 */
@Injectable()
export class DealClosing {
  constructor(
    private readonly deals: DealsRepository,
    private readonly events: DealEvents,
    private readonly properties: PropertiesService,
    private readonly clients: ClientsService,
    private readonly audit: AuditService,
    private readonly settings: AgencySettingsService,
  ) {}

  async win(
    deal: DealCore,
    property: ViewableProperty,
    finalValue: string,
    context: AuditContext,
    tx: DbClient,
  ): Promise<void> {
    const closedAt = new Date();
    await this.events.move(
      deal,
      { stage: DealStage.WON, note: null, finalValue, closedAt },
      'deal.won',
      context,
      tx,
    );
    await this.properties.applyDealStatus(
      property,
      closingStatusFor(property.listingType),
      context,
      tx,
    );
    await this.loseOthers(property.id, deal.id, context, tx);
    await this.clients.closeAfterWin(
      deal.clientId,
      deal.agentProfileId,
      await this.deals.clientHasOtherOpenDeals(deal.clientId, deal.id, tx),
      context,
      tx,
    );
    await this.createCommission(deal, finalValue, closedAt, context, tx);
  }

  /** §4: the listing is gone, so the other open deals on it are lost. */
  private async loseOthers(
    propertyId: string,
    wonDealId: string,
    context: AuditContext,
    tx: DbClient,
  ): Promise<void> {
    const others = await this.deals.lockOtherOpen(propertyId, wonDealId, tx);
    for (const other of others) {
      await this.events.move(
        other,
        {
          stage: DealStage.LOST,
          note: LOST_ELSEWHERE_NOTE,
          lostReason: DealLostReason.PROPERTY_UNAVAILABLE,
          lostNote: LOST_ELSEWHERE_NOTE,
          lostAtStage: other.stage,
          closedAt: new Date(),
        },
        'deal.lost_property_unavailable',
        context,
        tx,
      );
    }
  }

  /**
   * commissions.md §2: the agent's sale or rental rate (by the deal type),
   * else the agency default; the rate and its basis are saved.
   */
  private async createCommission(
    deal: DealCore,
    finalValue: string,
    wonAt: Date,
    context: AuditContext,
    tx: DbClient,
  ): Promise<void> {
    // The defaults an admin set (agency-settings.md §3): new commissions only.
    const agency = await this.settings.current();
    const { basis, rate } = commissionRateFor(
      deal.dealType,
      await this.deals.agentCommissionRates(deal.agentProfileId, tx),
      {
        sale: agency.defaultSaleCommissionRate,
        rental: agency.defaultRentalCommissionRate,
      },
    );
    const amount = commissionAmount(finalValue, rate);
    const id = await this.deals.createCommission(
      {
        dealId: deal.id,
        agentId: deal.agentProfileId,
        amount,
        currency: deal.currency,
        rate,
        basis,
        wonAt,
      },
      tx,
    );
    await this.audit.record(
      context,
      {
        action: 'commission.created',
        entityType: 'Commission',
        entityId: id,
        after: {
          dealId: deal.id,
          agentProfileId: deal.agentProfileId,
          finalValue,
          rate,
          basis,
          amount,
          currency: deal.currency,
          status: 'PENDING',
        },
      },
      tx,
    );
  }
}
