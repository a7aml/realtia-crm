import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { Injectable } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { trim } from '../../../common/utils/transforms.js';
import {
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
} from '../../search/dto/search.dto.js';
import { SearchService } from '../../search/search.service.js';
import {
  type AssistantTool,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';

const RECORD_TYPES = ['client', 'owner', 'property', 'deal', 'any'] as const;
type FindType = (typeof RECORD_TYPES)[number];

export class FindRecordsArguments {
  @Transform(trim)
  @IsString()
  @MinLength(MIN_QUERY_LENGTH)
  @MaxLength(MAX_QUERY_LENGTH)
  query!: string;

  @IsIn(RECORD_TYPES)
  record_type!: FindType;
}

/**
 * The agent's clients, owners, listings (own and shared) and deals by name,
 * through global search, so the same scope applies (ai-assistant.md §2).
 */
@Injectable()
export class FindRecordsTool implements AssistantTool<FindRecordsArguments> {
  static readonly definition: AiToolSpec = {
    name: 'find_records',
    description:
      "Search the agent's own clients, owners, listings and deals by name. Use it before any action that needs a record.",
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'A name the agent said, or part of one (at least 2 characters). Never empty.',
        },
        record_type: { type: 'string', enum: [...RECORD_TYPES] },
      },
      required: ['query', 'record_type'],
      additionalProperties: false,
    },
  };
  readonly definition = FindRecordsTool.definition;
  readonly risk = ToolRisk.READ;
  readonly argumentsType = FindRecordsArguments;

  constructor(private readonly search: SearchService) {}

  recordIds(): string[] {
    return [];
  }

  async execute(
    args: FindRecordsArguments,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    const hits = await this.search.find(context.user, args.query);
    const wanted = (type: FindType) =>
      args.record_type === 'any' || args.record_type === type;
    // Names, titles and statuses only (§7): no prices or contact details.
    const result = {
      clients: wanted('client')
        ? hits.clients.items.map(({ id, name, status }) => ({
            id,
            name,
            status,
          }))
        : [],
      owners: wanted('owner')
        ? hits.owners.items.map(({ id, name }) => ({ id, name }))
        : [],
      properties: wanted('property')
        ? hits.properties.items.map(({ id, title, status, shared }) => ({
            id,
            title,
            status,
            shared,
          }))
        : [],
      deals: wanted('deal')
        ? hits.deals.items.map(({ id, clientName, propertyTitle, stage }) => ({
            id,
            client: clientName,
            property: propertyTitle,
            stage,
          }))
        : [],
    };
    const referencedIds = [
      ...result.clients,
      ...result.owners,
      ...result.properties,
      ...result.deals,
    ].map((hit) => hit.id);
    return { result, referencedIds };
  }
}
