import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { Injectable } from '@nestjs/common';
import { IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ActivityType } from '../../../generated/prisma/client.js';
import { ActivitiesService } from '../../activities/activities.service.js';
import { MAX_BODY_LENGTH } from '../../activities/activities.types.js';
import { CreateActivityDto } from '../../activities/dto/activity.dto.js';
import {
  type AssistantTool,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';
import {
  moduleInput,
  TOOL_RECORD_TYPES,
  type ToolRecordType,
  toModuleRecordType,
} from './module-input.js';

export class LogNoteArguments {
  @IsIn(TOOL_RECORD_TYPES) record_type!: ToolRecordType;
  @IsUUID() record_id!: string;
  @IsString() @MinLength(1) @MaxLength(MAX_BODY_LENGTH) body!: string;
}

/** A Note activity, through ActivitiesService.create (activities.md §1–2). */
@Injectable()
export class LogNoteTool implements AssistantTool<LogNoteArguments> {
  static readonly definition: AiToolSpec = {
    name: 'log_note',
    description:
      'Log a note on one of the agent’s clients, owners, listings or deals found with find_records.',
    parameters: {
      type: 'object',
      properties: {
        record_type: { type: 'string', enum: [...TOOL_RECORD_TYPES] },
        record_id: { type: 'string' },
        body: { type: 'string' },
      },
      required: ['record_type', 'record_id', 'body'],
      additionalProperties: false,
    },
  };
  readonly definition = LogNoteTool.definition;
  readonly risk = ToolRisk.WRITE;
  readonly argumentsType = LogNoteArguments;

  constructor(private readonly activities: ActivitiesService) {}

  recordIds(args: LogNoteArguments): string[] {
    return [args.record_id];
  }

  async execute(
    args: LogNoteArguments,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    const input = moduleInput(CreateActivityDto, {
      type: ActivityType.NOTE,
      body: args.body,
      record: {
        type: toModuleRecordType(args.record_type),
        id: args.record_id,
      },
    });
    const note = await this.activities.create(
      context.user,
      input,
      context.request,
    );
    return {
      result: {
        done: 'note logged',
        record: { type: args.record_type, id: args.record_id },
        note: { id: note.id },
      },
      referencedIds: [note.id, args.record_id],
    };
  }
}
