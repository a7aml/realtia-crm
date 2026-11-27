import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import type { RecordScope } from '../access/record-scope.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { ViewableProperty } from '../properties/properties.types.js';
import { dealErrors } from './deals.errors.js';
import { dealsPolicy } from './deals.policy.js';
import { DealsRepository } from './deals.repository.js';
import type { DealCore, DealRow } from './deals.types.js';

export type DealWork<T> = (
  deal: DealCore,
  property: ViewableProperty,
  tx: DbClient,
) => Promise<T>;

/**
 * Who may read and write a deal (deals.md §1), shared by deals, offers and
 * contracts: 404 when the deal is not readable, 403 for the listing agent
 * and the admin on writes. Writes lock property → deal (one lock order).
 */
@Injectable()
export class DealAccess {
  constructor(
    private readonly access: AccessService,
    private readonly deals: DealsRepository,
    private readonly properties: PropertiesService,
    private readonly transactions: TransactionRunner,
  ) {}

  async readable(
    user: AuthUser,
    dealId: string,
  ): Promise<{ scope: RecordScope; row: DealRow }> {
    const scope = await this.access.scopeFor(user);
    const row = await this.deals.findReadable(dealId, scope);
    if (!row) throw dealErrors.notFound();
    return { scope, row };
  }

  /**
   * Runs `work` in one transaction on the deal agent's own deal, locked.
   * With `version`, a stale read is refused (DEAL_CONFLICT).
   */
  async asDealAgent<T>(
    user: AuthUser,
    dealId: string,
    work: DealWork<T>,
    version?: number,
  ): Promise<{ agentProfileId: string; result: T }> {
    const { scope, row } = await this.readable(user, dealId);
    const agentProfileId = dealsPolicy.writerAgentId(scope);
    dealsPolicy.assertDealAgent(
      dealsPolicy.accessOf(scope, row.agentProfileId),
    );
    const result = await this.transactions.run(async (tx) => {
      const property = await this.properties.lockForDeal(row.propertyId, tx);
      const deal = await this.deals.lock(dealId, tx);
      if (version !== undefined) {
        dealsPolicy.assertVersion(deal.version, version);
      }
      return work(deal, property, tx);
    });
    return { agentProfileId, result };
  }
}
