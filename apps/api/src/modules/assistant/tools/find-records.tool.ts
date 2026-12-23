import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { Injectable } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { trim } from '../../../common/utils/transforms.js';
import {
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
} from '../../search/dto/search.dto.js';
import { AccessService } from '../../access/access.service.js';
import { SearchService } from '../../search/search.service.js';
import {
  type CloseMatchType,
  NameMatchRepository,
} from './name-match.repository.js';
import {
  type AssistantTool,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';

const CLOSE_MATCH_NOTE =
  'No exact match. close_matches are spelled like what the agent said. Ask the agent which one they meant (or whether none); after they confirm, look the confirmed name up again before using it.';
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
      "Search the agent's own clients, owners, listings and deals by name. Use it before any action that needs a record. When nothing matches exactly, it lists close_matches (similar spellings, names only) to confirm with the agent.",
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

  constructor(
    private readonly search: SearchService,
    private readonly access: AccessService,
    private readonly names: NameMatchRepository,
  ) {}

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
    const closeMatches = await this.closeMatches(args, context, result);
    return {
      result:
        closeMatches.length > 0
          ? {
              ...result,
              close_matches: closeMatches,
              note: CLOSE_MATCH_NOTE,
            }
          : result,
      referencedIds,
    };
  }

  /**
   * Spoken or typed names are often slightly off ("Cloe Ang"). For each
   * wanted type with no exact hit, names spelled alike are listed by name
   * only, with no id: the assistant cannot act on one until the agent
   * confirms it and it is looked up again (ai-assistant.md §3).
   */
  private async closeMatches(
    args: FindRecordsArguments,
    context: ToolContext,
    exact: Record<'clients' | 'owners' | 'properties' | 'deals', unknown[]>,
  ): Promise<{ type: CloseMatchType; name: string }[]> {
    const empty = (
      [
        ['client', exact.clients],
        ['owner', exact.owners],
        ['property', exact.properties],
        ['deal', exact.deals],
      ] as const
    )
      .filter(
        ([type, hits]) =>
          (args.record_type === 'any' || args.record_type === type) &&
          hits.length === 0,
      )
      .map(([type]) => type);
    if (empty.length === 0) return [];
    const scope = await this.access.scopeFor(context.user);
    if (scope.kind !== 'agent') return [];
    const rows = await this.names.closeMatches(
      scope.agentProfileId,
      args.query,
      empty,
    );
    return rows.map((row) => ({ type: row.type, name: row.label }));
  }
}
