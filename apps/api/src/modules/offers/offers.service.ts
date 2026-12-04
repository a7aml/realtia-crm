import { Injectable } from '@nestjs/common';
import {
  NotificationType,
  OfferParty,
  OfferStatus,
  PropertyStatus,
} from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import { AuditService } from '../audit/audit.service.js';
import { DealAccess, type DealWork } from '../deals/deal-access.service.js';
import { DealEvents } from '../deals/deal-events.service.js';
import { DealsService } from '../deals/deals.service.js';
import type { DealCore } from '../deals/deals.types.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { ViewableProperty } from '../properties/properties.types.js';
import type { DealDetailDto } from '../deals/dto/deal-responses.dto.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { CounterOfferDto, CreateOfferDto } from './dto/offer-input.dto.js';
import { offerErrors } from './offers.errors.js';
import { offersPolicy } from './offers.policy.js';
import { isOfferClash, OffersRepository } from './offers.repository.js';
import type { OfferRow } from './offers.types.js';

const ENTITY = 'Offer';

const OTHER_PARTY: Record<OfferParty, OfferParty> = {
  [OfferParty.CLIENT]: OfferParty.OWNER,
  [OfferParty.OWNER]: OfferParty.CLIENT,
};

/** A clash on the partial unique indexes becomes `replacement`. */
async function mapClash<T>(
  work: Promise<T>,
  replacement: () => Error,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isOfferClash(error)) throw replacement();
    throw error;
  }
}

function snapshot(offer: OfferRow) {
  return {
    dealId: offer.dealId,
    parentOfferId: offer.parentOfferId,
    madeBy: offer.madeBy,
    amount: offer.amount,
    currency: offer.currency,
    status: offer.status,
    expiresAt: offer.expiresAt?.toISOString() ?? null,
  };
}

/**
 * Offers on a deal (docs/business/offers.md), recorded by the deal agent.
 * Every write locks property, deal, then offer; moves the deal when an
 * event says so (deals.md §3); and answers with the updated deal.
 */
@Injectable()
export class OffersService {
  constructor(
    private readonly offers: OffersRepository,
    private readonly dealAccess: DealAccess,
    private readonly deals: DealsService,
    private readonly events: DealEvents,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /** §3: one pending offer at a time; the first moves the deal to OFFER. */
  create(
    user: AuthUser,
    dealId: string,
    input: CreateOfferDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (deal, property, tx) => {
      offersPolicy.assertDealTakesOffers(deal.stage);
      offersPolicy.assertCurrency(
        input.currency ?? deal.currency,
        deal.currency,
      );
      const expiresAt = input.expiresAt ?? null;
      offersPolicy.assertFutureExpiry(expiresAt, new Date());
      offersPolicy.assertCanAdd(await this.offers.state(dealId, tx));
      const id = await mapClash(
        this.offers.create(
          {
            dealId,
            parentOfferId: null,
            madeBy: input.madeBy,
            amount: input.amount,
            currency: deal.currency,
            conditions: input.conditions ?? null,
            expiresAt,
            createdById: context.actorId,
          },
          tx,
        ),
        offerErrors.pendingExists,
      );
      await this.record(context, 'offer.created', null, id, tx);
      if (input.madeBy === OfferParty.CLIENT) {
        await this.notifyListingAgent(deal, property, context, tx);
      }
      await this.notifyParties(
        deal.id,
        context,
        tx,
        (title) =>
          input.madeBy === OfferParty.CLIENT
            ? `Your offer on ${title} was recorded`
            : `The owner made an offer on ${title}`,
        (title) =>
          input.madeBy === OfferParty.CLIENT
            ? `New offer on ${title}`
            : `Your offer on ${title} was recorded`,
      );
      await this.events.apply(deal, 'OFFER_MADE', context, tx);
    });
  }

  /**
   * §4: the pending offer becomes COUNTERED and the answer from the other
   * party is the new pending offer; the deal moves to NEGOTIATION.
   */
  counter(
    user: AuthUser,
    dealId: string,
    offerId: string,
    input: CounterOfferDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (deal, property, tx) => {
      offersPolicy.assertDealTakesOffers(deal.stage);
      const now = new Date();
      const expiresAt = input.expiresAt ?? null;
      offersPolicy.assertFutureExpiry(expiresAt, now);
      const before = await this.answer(
        offerId,
        dealId,
        OfferStatus.COUNTERED,
        now,
        tx,
      );
      await this.record(context, 'offer.countered', before, offerId, tx);
      const id = await this.offers.create(
        {
          dealId,
          parentOfferId: offerId,
          madeBy: OTHER_PARTY[before.madeBy],
          amount: input.amount,
          currency: deal.currency,
          conditions: input.conditions ?? null,
          expiresAt,
          createdById: context.actorId,
        },
        tx,
      );
      await this.record(context, 'offer.created', null, id, tx);
      if (OTHER_PARTY[before.madeBy] === OfferParty.CLIENT) {
        await this.notifyListingAgent(deal, property, context, tx);
      }
      await this.notifyParties(
        deal.id,
        context,
        tx,
        (title) =>
          OTHER_PARTY[before.madeBy] === OfferParty.CLIENT
            ? `Your counter-offer on ${title} was recorded`
            : `The owner countered your offer on ${title}`,
        (title) =>
          OTHER_PARTY[before.madeBy] === OfferParty.CLIENT
            ? `New counter-offer on ${title}`
            : `Your counter-offer on ${title} was recorded`,
      );
      await this.events.apply(deal, 'COUNTER_OFFER_MADE', context, tx);
    });
  }

  /** §4: one accepted offer per deal; the listing goes under offer. */
  accept(
    user: AuthUser,
    dealId: string,
    offerId: string,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (deal, property, tx) => {
      offersPolicy.assertDealTakesOffers(deal.stage);
      const before = await mapClash(
        this.answer(offerId, dealId, OfferStatus.ACCEPTED, new Date(), tx),
        offerErrors.alreadyAccepted,
      );
      await this.record(context, 'offer.accepted', before, offerId, tx);
      const accepted = (title: string) => `An offer on ${title} was accepted`;
      await this.notifyParties(deal.id, context, tx, accepted, accepted);
      await this.properties.applyDealStatus(
        property,
        PropertyStatus.UNDER_OFFER,
        context,
        tx,
      );
    });
  }

  reject(
    user: AuthUser,
    dealId: string,
    offerId: string,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.close(user, dealId, offerId, OfferStatus.REJECTED, context);
  }

  withdraw(
    user: AuthUser,
    dealId: string,
    offerId: string,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.close(user, dealId, offerId, OfferStatus.WITHDRAWN, context);
  }

  private close(
    user: AuthUser,
    dealId: string,
    offerId: string,
    status: OfferStatus,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.write(user, dealId, async (deal, _property, tx) => {
      offersPolicy.assertDealOpen(deal.stage);
      const before = await this.answer(offerId, dealId, status, new Date(), tx);
      await this.record(
        context,
        `offer.${status.toLowerCase()}`,
        before,
        offerId,
        tx,
      );
      // client-portal.md §4: rejections reach the client; withdrawals are
      // the agent's housekeeping.
      if (status === OfferStatus.REJECTED) {
        const rejected = (title: string) => `An offer on ${title} was rejected`;
        await this.notifyParties(deal.id, context, tx, rejected, rejected);
      }
    });
  }

  /** The deal's client and the listing's owner (client and owner portal §4). */
  private async notifyParties(
    dealId: string,
    context: RequestContext,
    tx: DbClient,
    clientTitle: (propertyTitle: string) => string,
    ownerTitle: (propertyTitle: string) => string,
  ): Promise<void> {
    const common = {
      dealId,
      actorId: context.actorId,
      type: NotificationType.OFFER_UPDATED,
    };
    await this.notifications.notifyDealClient(tx, {
      ...common,
      title: clientTitle,
    });
    await this.notifications.notifyDealOwner(tx, {
      ...common,
      title: ownerTitle,
    });
  }

  /** Locks the deal's offer, checks the move and records the answer. */
  private async answer(
    offerId: string,
    dealId: string,
    to: OfferStatus,
    now: Date,
    tx: DbClient,
  ): Promise<OfferRow> {
    const offer = await this.offers.lock(offerId, dealId, tx);
    if (!offer) throw offerErrors.notFound();
    offersPolicy.assertAnswerable(offer, to, now);
    await this.offers.setStatus(offerId, to, now, tx);
    return offer;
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

  /**
   * notifications.md §2: a client's offer on your listing, through another
   * agent's deal. Not sent for offers on your own deal.
   */
  private async notifyListingAgent(
    deal: DealCore,
    property: ViewableProperty,
    context: RequestContext,
    tx: DbClient,
  ): Promise<void> {
    if (
      !property.agentProfileId ||
      property.agentProfileId === deal.agentProfileId
    ) {
      return;
    }
    const listingAgent = await tx.agentProfile.findUnique({
      where: { id: property.agentProfileId },
      select: { userId: true },
    });
    if (!listingAgent) return;
    await this.notifications.notify(tx, {
      userId: listingAgent.userId,
      actorId: context.actorId,
      type: NotificationType.OFFER_RECEIVED,
      title: `New offer on ${property.title}`,
      link: `/deals/${deal.id}`,
    });
  }

  private async record(
    context: RequestContext,
    action: string,
    before: OfferRow | null,
    offerId: string,
    tx: DbClient,
  ): Promise<void> {
    const after = await this.offers.findById(offerId, tx);
    await this.audit.record(
      context,
      {
        action,
        entityType: ENTITY,
        entityId: offerId,
        before: before ? snapshot(before) : null,
        after: snapshot(after),
      },
      tx,
    );
  }
}
