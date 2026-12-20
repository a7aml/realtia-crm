import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { Injectable } from '@nestjs/common';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  LOCAL_DATE_TIME,
  toLocalDateTime,
} from '../../../common/time/local-date-time.js';
import { CreateViewingDto } from '../../viewings/dto/viewing-input.dto.js';
import { ViewingsService } from '../../viewings/viewings.service.js';
import {
  type AssistantTool,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';
import { instantOf, moduleInput } from './module-input.js';

export class BookViewingArguments {
  @IsUUID() client_id!: string;
  @IsUUID() property_id!: string;
  @Matches(LOCAL_DATE_TIME) start_local!: string;
  @IsOptional() @IsInt() @Min(15) @Max(180) duration_minutes!: number | null;
  @IsOptional() @IsString() @MaxLength(2000) notes!: string | null;
}

/**
 * Books a viewing through ViewingsService.create, so its rules apply: the
 * agent's own client, an open listing, a future time, no overlap
 * (viewings.md §3). Runs without a confirm (ai-assistant.md §2).
 */
@Injectable()
export class BookViewingTool implements AssistantTool<BookViewingArguments> {
  static readonly definition: AiToolSpec = {
    name: 'book_viewing',
    description:
      'Book a viewing for one of the agent’s clients at a listing. Find both with find_records first.',
    parameters: {
      type: 'object',
      properties: {
        client_id: { type: 'string' },
        property_id: { type: 'string' },
        start_local: {
          type: 'string',
          description: 'YYYY-MM-DDTHH:MM, agency time',
        },
        duration_minutes: {
          type: ['integer', 'null'],
          description: '15 to 180; null for the default 30',
        },
        notes: { type: ['string', 'null'] },
      },
      required: [
        'client_id',
        'property_id',
        'start_local',
        'duration_minutes',
        'notes',
      ],
      additionalProperties: false,
    },
  };
  readonly definition = BookViewingTool.definition;
  readonly risk = ToolRisk.WRITE;
  readonly argumentsType = BookViewingArguments;

  constructor(private readonly viewings: ViewingsService) {}

  recordIds(args: BookViewingArguments): string[] {
    return [args.client_id, args.property_id];
  }

  async execute(
    args: BookViewingArguments,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    const input = moduleInput(CreateViewingDto, {
      clientId: args.client_id,
      propertyId: args.property_id,
      scheduledAt: instantOf(args.start_local, context.timeZone),
      ...(args.duration_minutes
        ? { durationMinutes: args.duration_minutes }
        : {}),
      notes: args.notes,
    });
    const viewing = await this.viewings.create(
      context.user,
      input,
      context.request,
    );
    const local = (iso: string) =>
      toLocalDateTime(new Date(iso), context.timeZone);
    return {
      result: {
        done: 'viewing booked',
        record: { type: 'viewing', id: viewing.id },
        start: local(viewing.scheduledAt),
        end: local(viewing.endsAt),
        status: viewing.status,
        property: viewing.property.title,
        client: viewing.client
          ? `${viewing.client.firstName} ${viewing.client.lastName}`
          : null,
      },
      referencedIds: [viewing.id, args.client_id, args.property_id],
    };
  }
}
