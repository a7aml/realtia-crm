import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { AppException } from '../../../common/exceptions/app.exception.js';
import { DealLostReason, DealStage } from '../../../generated/prisma/client.js';
import { DealsService } from '../../deals/deals.service.js';
import type { DealDetailDto } from '../../deals/dto/deal-responses.dto.js';
import {
  LoseDealDto,
  MoveDealDto,
  ReopenDealDto,
} from '../../deals/dto/deal-input.dto.js';
import {
  type AssistantTool,
  type PreparedAction,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';
import { moduleInput } from './module-input.js';
import { ToolErrorCode } from './tool-registry.js';

// WON comes only from a signed contract (deals.md §3).
const TARGET_STAGES = [
  DealStage.NEW,
  DealStage.VIEWING,
  DealStage.OFFER,
  DealStage.NEGOTIATION,
  DealStage.CONTRACT,
  DealStage.LOST,
] as const;
type TargetStage = (typeof TARGET_STAGES)[number];
const LOST_REASONS = Object.values(DealLostReason);

export class ChangeDealStageArguments {
  @IsUUID() deal_id!: string;
  @IsIn(TARGET_STAGES) to_stage!: TargetStage;
  @IsOptional() @IsString() @MaxLength(500) note!: string | null;
  @IsOptional() @IsIn(LOST_REASONS) lost_reason!: DealLostReason | null;
  /** Set by prepare(), never by the model: the version the card showed. */
  @IsOptional() @IsInt() @Min(0) version?: number;
}

type Move =
  | { kind: 'move'; input: MoveDealDto }
  | { kind: 'lose'; input: LoseDealDto }
  | { kind: 'reopen'; input: ReopenDealDto };

/**
 * Moves a deal through DealsService (deals.md §3): forward when its
 * requirement is met, one step back with a note, to LOST with a reason, or
 * a LOST deal back to the stage it was lost at. Waits for Confirm.
 */
@Injectable()
export class ChangeDealStageTool implements AssistantTool<ChangeDealStageArguments> {
  static readonly definition: AiToolSpec = {
    name: 'change_deal_stage',
    description:
      'Move one of the agent’s deals to another stage. Going back needs a note; LOST needs a lost_reason (and a note for OTHER). To reopen a LOST deal, give the stage it was lost at. The agent confirms before it runs.',
    parameters: {
      type: 'object',
      properties: {
        deal_id: { type: 'string' },
        to_stage: { type: 'string', enum: [...TARGET_STAGES] },
        note: { type: ['string', 'null'] },
        lost_reason: {
          type: ['string', 'null'],
          enum: [...LOST_REASONS, null],
        },
      },
      required: ['deal_id', 'to_stage', 'note', 'lost_reason'],
      additionalProperties: false,
    },
  };
  readonly definition = ChangeDealStageTool.definition;
  readonly risk = ToolRisk.CONFIRM;
  readonly argumentsType = ChangeDealStageArguments;

  constructor(private readonly deals: DealsService) {}

  recordIds(args: ChangeDealStageArguments): string[] {
    return [args.deal_id];
  }

  async prepare(
    args: ChangeDealStageArguments,
    context: ToolContext,
  ): Promise<PreparedAction<ChangeDealStageArguments>> {
    // Reads with the agent's access: someone else's deal is not found.
    const deal = await this.deals.get(context.user, args.deal_id);
    const prepared = { ...args, version: deal.version };
    this.moveOf(deal, prepared);
    return {
      summary: {
        change: 'deal stage',
        deal: `${fullName(deal.client)} · ${deal.property.title}`,
        from: deal.stage,
        to: args.to_stage,
        note: args.note,
        lost_reason: args.lost_reason,
      },
      args: prepared,
      referencedIds: [deal.id, deal.client.id, deal.property.id],
    };
  }

  async execute(
    args: ChangeDealStageArguments,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    const current = await this.deals.get(context.user, args.deal_id);
    const move = this.moveOf(current, args);
    const { user, request } = context;
    const deal =
      move.kind === 'move'
        ? await this.deals.move(user, args.deal_id, move.input, request)
        : move.kind === 'lose'
          ? await this.deals.lose(user, args.deal_id, move.input, request)
          : await this.deals.reopen(user, args.deal_id, move.input, request);
    return {
      result: {
        done: 'deal stage changed',
        record: { type: 'deal', id: deal.id },
        stage: deal.stage,
      },
      referencedIds: [deal.id],
    };
  }

  /** Which DealsService write the change is; the service checks the rest. */
  private moveOf(
    deal: Pick<DealDetailDto, 'stage' | 'lostAtStage'>,
    args: ChangeDealStageArguments,
  ): Move {
    const version = args.version;
    if (args.to_stage === DealStage.LOST) {
      return {
        kind: 'lose',
        input: moduleInput(LoseDealDto, {
          version,
          reason: args.lost_reason,
          note: args.note,
        }),
      };
    }
    if (deal.stage === DealStage.LOST) {
      if (args.to_stage !== deal.lostAtStage) {
        throw invalid(
          `A lost deal reopens at the stage it was lost at (${deal.lostAtStage ?? 'unknown'}).`,
        );
      }
      return { kind: 'reopen', input: moduleInput(ReopenDealDto, { version }) };
    }
    if (args.lost_reason) {
      throw invalid('lost_reason is only for a move to LOST.');
    }
    return {
      kind: 'move',
      input: moduleInput(MoveDealDto, {
        version,
        stage: args.to_stage,
        note: args.note,
      }),
    };
  }
}

const invalid = (message: string) =>
  new AppException({
    code: ToolErrorCode.INVALID_ARGUMENTS,
    status: HttpStatus.BAD_REQUEST,
    message,
  });

const fullName = (person: DealDetailDto['client']) =>
  `${person.firstName} ${person.lastName}`;
