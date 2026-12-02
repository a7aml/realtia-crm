import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TaskPriority, TaskStatus } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';
import { RECORD_TYPES, type RecordType } from '../../access/linked-records.js';
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  TASK_VIEWS,
  type TaskView,
} from '../tasks.types.js';

/** The record a task is linked to (tasks.md §1). */
export class TaskRecordDto {
  @ApiProperty({ enum: RECORD_TYPES })
  @IsIn(RECORD_TYPES)
  type!: RecordType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string;
}

export class CreateTaskDto {
  @ApiProperty({ minLength: 1, maxLength: MAX_TITLE_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TITLE_LENGTH)
  title!: string;

  @ApiPropertyOptional({ maxLength: MAX_DESCRIPTION_LENGTH, nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_DESCRIPTION_LENGTH)
  description?: string | null;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsISO8601({ strict: true })
  dueAt?: string | null;

  @ApiPropertyOptional({ enum: TaskPriority, default: TaskPriority.MEDIUM })
  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @ApiPropertyOptional({
    type: TaskRecordDto,
    nullable: true,
    description: 'None: a General task',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskRecordDto)
  record?: TaskRecordDto | null;
}

/** Only what is sent changes; null clears description, due time or link. */
export class UpdateTaskDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: MAX_TITLE_LENGTH })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_TITLE_LENGTH)
  title?: string;

  @ApiPropertyOptional({ maxLength: MAX_DESCRIPTION_LENGTH, nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_DESCRIPTION_LENGTH)
  description?: string | null;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsISO8601({ strict: true })
  dueAt?: string | null;

  @ApiPropertyOptional({ enum: TaskPriority })
  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @ApiPropertyOptional({ type: TaskRecordDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => TaskRecordDto)
  record?: TaskRecordDto | null;
}

export class ChangeTaskStatusDto {
  @ApiProperty({ enum: TaskStatus })
  @IsEnum(TaskStatus)
  status!: TaskStatus;
}

export class ListTasksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TASK_VIEWS, description: 'A group of /tasks' })
  @IsOptional()
  @IsIn(TASK_VIEWS)
  view?: TaskView;

  @ApiPropertyOptional({
    enum: RECORD_TYPES,
    description: 'With recordId: one record. Alone: a filter.',
  })
  @ValidateIf((dto: ListTasksQueryDto) => dto.recordId !== undefined)
  @IsIn(RECORD_TYPES)
  recordType?: RecordType;

  @ApiPropertyOptional({ format: 'uuid', description: "One record's tasks" })
  @IsOptional()
  @IsUUID()
  recordId?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'On a record page: also done and cancelled tasks',
  })
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeClosed = false;

  @ApiPropertyOptional({ enum: TaskStatus })
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({ enum: TaskPriority })
  @IsOptional()
  @IsEnum(TaskPriority)
  priority?: TaskPriority;

  @ApiPropertyOptional({ description: 'Title contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class TaskPersonDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

export class TaskLinkDto {
  @ApiProperty({ enum: RECORD_TYPES }) type!: RecordType;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ description: 'False when the record is no longer yours' })
  canOpen!: boolean;
}

export class TaskDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ format: 'date-time', nullable: true }) dueAt!: string | null;
  @ApiProperty({ enum: TaskStatus }) status!: TaskStatus;
  @ApiProperty({ enum: TaskPriority }) priority!: TaskPriority;
  @ApiProperty({ format: 'date-time', nullable: true })
  completedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: TaskPersonDto }) assignedTo!: TaskPersonDto;
  @ApiProperty({ type: TaskPersonDto }) createdBy!: TaskPersonDto;
  @ApiProperty({ type: TaskLinkDto, nullable: true })
  record!: TaskLinkDto | null;
  @ApiProperty() isOverdue!: boolean;
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() canDelete!: boolean;
  @ApiProperty({ enum: TaskStatus, isArray: true })
  nextStatuses!: TaskStatus[];
}

export class TaskPageDto {
  @ApiProperty({ type: [TaskDto] }) items!: TaskDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty({
    nullable: true,
    description: "On one record's page: whether the user may add tasks to it",
  })
  canAdd!: boolean | null;
}
