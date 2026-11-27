import { Injectable } from '@nestjs/common';
import { DealStage, PropertyStatus } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import type { RecordScope } from '../access/record-scope.js';
import { ClientsService } from '../clients/clients.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { ViewableProperty } from '../properties/properties.types.js';
import { DealEvents } from './deal-events.service.js';
import { PIPELINE } from './deal-stage.machine.js';
import type {
  CreateDealDto,
  LoseDealDto,
  MoveDealDto,
  ReopenDealDto,
  UpdateDealDto,
} from './dto/deal-input.dto.js';
import type {
  BoardQueryDto,
  ListDealsQueryDto,
} from './dto/list-deals-query.dto.js';
import type {
  DealBoardDto,
  DealDetailDto,
  DealListResponseDto,
} from './dto/deal-responses.dto.js';
import { dealErrors } from './deals.errors.js';
import { toCard, toDetail } from './deals.mapper.js';
import { dealsPolicy } from './deals.policy.js';
import { DealsRepository, isOpenDealClash } from './deals.repository.js';
import type { DealCore, DealRow } from './deals.types.js';

/** Deals loaded per board column; the rest come from the list. */
const CARDS_PER_STAGE = 50;
const BOARD_STAGES: readonly DealStage[] = [...PIPELINE, DealStage.LOST];

/** Turns the other module's "not found" into this module's answer. */
async function mapNotFound<T>(
  work: Promise<T>,
  code: string,
  replacement: () => AppException,
): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof AppException && error.code === code) {
      throw replacement();
    }
    throw error;
  }
}

/** One open deal per client + listing: a clash becomes DEAL_ALREADY_EXISTS. */
async function mapClash<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (isOpenDealClash(error)) throw dealErrors.alreadyExists();
    throw error;
  }
}

type DealWork = (
  deal: DealCore,
  property: ViewableProperty,
  tx: DbClient,
) => Promise<void>;

/** The pipeline (docs/business/deals.md). Deal agents write; others read. */
@Injectable()
export class DealsService {
  constructor(
    private readonly deals: DealsRepository,
    private readonly events: DealEvents,
    private readonly access: AccessService,
    private readonly clients: ClientsService,
    private readonly properties: PropertiesService,
    private readonly transactions: TransactionRunner,
    private readonly config: AppConfigService,
  ) {}

  async list(
    user: AuthUser,
    query: ListDealsQueryDto,
  ): Promise<DealListResponseDto> {
    const scope = await this.access.scopeFor(user);
    const { rows, total } = await this.deals.list({ ...query, scope });
    return {
      items: rows.map((row) => this.card(scope, row)),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  /** §5: every column with its count and total, and its newest deals. */
  async board(user: AuthUser, query: BoardQueryDto): Promise<DealBoardDto> {
    const scope = await this.access.scopeFor(user);
    const filters = { ...query, scope };
    const currency = this.config.agency.currency;
    const [totals, cards] = await Promise.all([
      this.deals.stageTotals(filters, currency),
      this.deals.boardCards(filters, CARDS_PER_STAGE),
    ]);
    return {
      columns: BOARD_STAGES.map((stage) => {
        const total = totals.find((row) => row.stage === stage);
        return {
          stage,
          count: total?.count ?? 0,
          total: { amount: total?.total ?? '0', currency },
          deals: cards
            .filter((row) => row.stage === stage)
            .map((row) => this.card(scope, row)),
        };
      }),
    };
  }

  async get(user: AuthUser, id: string): Promise<DealDetailDto> {
    const scope = await this.access.scopeFor(user);
    const row = await this.deals.findReadable(id, scope);
    if (!row) throw dealErrors.notFound();
    return this.detail(scope, row);
  }

  /**
   * §2: own client (lead or active), open listing (own or shared) of the
   * same type, one open deal per client + listing. Starts at VIEWING when a
   * viewing exists. Lock order: property → client.
   */
  async create(
    user: AuthUser,
    input: CreateDealDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    const agentId = await this.writerAgentId(user);
    const id = await this.transactions.run(async (tx) => {
      const property = await mapNotFound(
        this.properties.holdForDeal(input.propertyId, agentId, tx),
        'PROPERTY_NOT_FOUND',
        dealErrors.propertyUnavailable,
      );
      dealsPolicy.assertListingOpen(property.status);
      dealsPolicy.assertTypeMatches(input.dealType, property.listingType);
      const client = await mapNotFound(
        this.clients.holdForDeal(input.clientId, agentId, tx),
        'CLIENT_NOT_FOUND',
        dealErrors.clientInvalid,
      );
      dealsPolicy.assertClientEligible(client.status);
      if (await this.deals.findOpenId(client.id, property.id, tx)) {
        throw dealErrors.alreadyExists();
      }
      const viewed = await this.deals.hasViewing(client.id, property.id, tx);
      const dealId = await mapClash(
        this.deals.create(
          {
            agentId,
            clientId: client.id,
            propertyId: property.id,
            dealType: input.dealType,
            stage: viewed ? DealStage.VIEWING : DealStage.NEW,
            expectedValue: input.expectedValue ?? property.price,
            currency: input.currency ?? property.currency,
          },
          context.actorId,
          tx,
        ),
      );
      await this.deals.linkViewings(dealId, client.id, property.id, tx);
      const after = await this.deals.findById(dealId, tx);
      await this.events.record(
        context,
        'deal.created',
        dealId,
        null,
        after,
        tx,
      );
      return dealId;
    });
    return this.ownDetail(agentId, id);
  }

  /** Decision: only the expected value is edited, while the deal is open. */
  async update(
    user: AuthUser,
    id: string,
    input: UpdateDealDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.writeOwn(user, id, input.version, async (deal, _p, tx) => {
      dealsPolicy.assertEditable(deal.stage);
      const before = await this.deals.findById(id, tx);
      await this.deals.setExpectedValue(id, input.expectedValue, tx);
      const after = await this.deals.findById(id, tx);
      await this.events.record(context, 'deal.updated', id, before, after, tx);
    });
  }

  /**
   * §3: one step forward when its requirement is met, or one step back with
   * a note. Going back withdraws the accepted offer (freeing the listing)
   * and, from CONTRACT, deletes the draft contract.
   */
  async move(
    user: AuthUser,
    id: string,
    input: MoveDealDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    const note = input.note ?? null;
    return this.writeOwn(
      user,
      id,
      input.version,
      async (deal, property, tx) => {
        const contract = await this.deals.findContract(id, tx);
        const move = dealsPolicy.assertManualMove(
          deal.stage,
          input.stage,
          await this.deals.facts(id, tx),
          note,
          contract?.status ?? null,
        );
        if (move.kind === 'forward') {
          await this.events.move(
            deal,
            { stage: move.to, note },
            'deal.moved_forward',
            context,
            tx,
          );
          return;
        }
        const backNote = note ?? '';
        if (deal.stage === DealStage.CONTRACT && contract) {
          await this.deals.deleteContract(contract.id, tx);
        }
        const withdrew = await this.deals.withdrawAcceptedOffer(
          id,
          backNote,
          tx,
        );
        await this.events.move(
          deal,
          { stage: move.to, note: backNote },
          'deal.moved_back',
          context,
          tx,
        );
        if (withdrew) {
          await this.events.releaseListing(property, id, context, tx);
        }
      },
    );
  }

  /** §3, §4: lost from an open stage; the listing may be freed. */
  async lose(
    user: AuthUser,
    id: string,
    input: LoseDealDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    const note = input.note ?? null;
    return this.writeOwn(
      user,
      id,
      input.version,
      async (deal, property, tx) => {
        dealsPolicy.assertLose(deal.stage, input.reason, note);
        await this.events.move(
          deal,
          {
            stage: DealStage.LOST,
            note,
            lostReason: input.reason,
            lostNote: note,
            lostAtStage: deal.stage,
            closedAt: new Date(),
          },
          'deal.lost',
          context,
          tx,
        );
        await this.events.releaseListing(property, id, context, tx);
      },
    );
  }

  /**
   * §3: back to the stage it was lost at, while the listing is open. A deal
   * that still holds an accepted offer puts the listing under offer again.
   */
  async reopen(
    user: AuthUser,
    id: string,
    input: ReopenDealDto,
    context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.writeOwn(
      user,
      id,
      input.version,
      async (deal, property, tx) => {
        const target = dealsPolicy.assertReopen(
          deal.stage,
          deal.lostAtStage,
          property.status,
        );
        await mapClash(
          this.events.move(
            deal,
            {
              stage: target,
              note: null,
              lostReason: null,
              lostNote: null,
              lostAtStage: null,
              closedAt: null,
            },
            'deal.reopened',
            context,
            tx,
          ),
        );
        const facts = await this.deals.facts(id, tx);
        if (facts.hasAcceptedOffer) {
          await this.properties.applyDealStatus(
            property,
            PropertyStatus.UNDER_OFFER,
            context,
            tx,
          );
        }
      },
    );
  }

  /**
   * Runs `work` on the deal agent's own deal: 404 when it is not readable,
   * 403 for the listing agent (§1). Locks property → deal, then checks the
   * version the client read.
   */
  private async writeOwn(
    user: AuthUser,
    id: string,
    version: number,
    work: DealWork,
  ): Promise<DealDetailDto> {
    const scope = await this.access.scopeFor(user);
    const agentId = dealsPolicy.writerAgentId(scope);
    const readable = await this.deals.findReadable(id, scope);
    if (!readable) throw dealErrors.notFound();
    dealsPolicy.assertDealAgent(
      dealsPolicy.accessOf(scope, readable.agentProfileId),
    );
    await this.transactions.run(async (tx) => {
      const property = await this.properties.lockForDeal(
        readable.propertyId,
        tx,
      );
      const deal = await this.deals.lock(id, tx);
      dealsPolicy.assertVersion(deal.version, version);
      await work(deal, property, tx);
    });
    return this.ownDetail(agentId, id);
  }

  private async ownDetail(agentId: string, id: string): Promise<DealDetailDto> {
    const scope: RecordScope = { kind: 'agent', agentProfileId: agentId };
    const row = await this.deals.findReadable(id, scope);
    if (!row) throw dealErrors.notFound();
    return this.detail(scope, row);
  }

  private async detail(
    scope: RecordScope,
    row: DealRow,
  ): Promise<DealDetailDto> {
    const access = dealsPolicy.accessOf(scope, row.agentProfileId);
    return toDetail(row, access, await this.deals.detailParts(row));
  }

  private card(scope: RecordScope, row: DealRow) {
    return toCard(row, dealsPolicy.accessOf(scope, row.agentProfileId));
  }

  private async writerAgentId(user: AuthUser): Promise<string> {
    return dealsPolicy.writerAgentId(await this.access.scopeFor(user));
  }
}
