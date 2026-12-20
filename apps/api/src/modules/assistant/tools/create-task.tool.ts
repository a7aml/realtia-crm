import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { Injectable } from '@nestjs/common';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  LOCAL_DATE_TIME,
  toLocalDateTime,
} from '../../../common/time/local-date-time.js';
import { TaskPriority } from '../../../generated/prisma/client.js';
import { CreateTaskDto } from '../../tasks/dto/task.dto.js';
import { TasksService } from '../../tasks/tasks.service.js';
import { MAX_TITLE_LENGTH } from '../../tasks/tasks.types.js';
import {
  type AssistantTool,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';
import {
  instantOf,
  moduleInput,
  TOOL_RECORD_TYPES,
  type ToolRecordType,
  toModuleRecordType,
} from './module-input.js';

const PRIORITIES = Object.values(TaskPriority);

export class CreateTaskArguments {
  @IsString() @MinLength(1) @MaxLength(MAX_TITLE_LENGTH) title!: string;
  @IsOptional() @Matches(LOCAL_DATE_TIME) due_local!: string | null;
  @IsOptional() @IsIn(PRIORITIES) priority!: TaskPriority | null;
  // A link needs both its type and its id, or neither.
  @ValidateIf((args: CreateTaskArguments) => args.record_id !== null)
  @IsIn(TOOL_RECORD_TYPES)
  record_type!: ToolRecordType | null;
  @ValidateIf((args: CreateTaskArguments) => args.record_type !== null)
  @IsUUID()
  record_id!: string | null;
}

/** A task for the agent, through TasksService.create (tasks.md §1, §3). */
@Injectable()
export class CreateTaskTool implements AssistantTool<CreateTaskArguments> {
  static readonly definition: AiToolSpec = {
    name: 'create_task',
    description:
      'Create a task for the agent, optionally linked to one of their records found with find_records.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        due_local: {
          type: ['string', 'null'],
          description: 'YYYY-MM-DDTHH:MM, agency time; null for no due time',
        },
        priority: { type: ['string', 'null'], enum: [...PRIORITIES, null] },
        record_type: {
          type: ['string', 'null'],
          enum: [...TOOL_RECORD_TYPES, null],
        },
        record_id: { type: ['string', 'null'] },
      },
      required: ['title', 'due_local', 'priority', 'record_type', 'record_id'],
      additionalProperties: false,
    },
  };
  readonly definition = CreateTaskTool.definition;
  readonly risk = ToolRisk.WRITE;
  readonly argumentsType = CreateTaskArguments;

  constructor(private readonly tasks: TasksService) {}

  recordIds(args: CreateTaskArguments): string[] {
    return args.record_id ? [args.record_id] : [];
  }

  async execute(
    args: CreateTaskArguments,
    context: ToolContext,
  ): Promise<ToolOutcome> {
    const input = moduleInput(CreateTaskDto, {
      title: args.title,
      dueAt: args.due_local
        ? instantOf(args.due_local, context.timeZone)
        : null,
      ...(args.priority ? { priority: args.priority } : {}),
      record:
        args.record_type && args.record_id
          ? { type: toModuleRecordType(args.record_type), id: args.record_id }
          : null,
    });
    const task = await this.tasks.create(context.user, input, context.request);
    return {
      result: {
        done: 'task created',
        record: { type: 'task', id: task.id },
        title: task.title,
        due: task.dueAt
          ? toLocalDateTime(new Date(task.dueAt), context.timeZone)
          : null,
        priority: task.priority,
      },
      referencedIds: args.record_id ? [task.id, args.record_id] : [task.id],
    };
  }
}
