import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ActivityType } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';
import { RECORD_TYPES, type RecordType } from '../../access/linked-records.js';
import {
  MAX_BODY_LENGTH,
  MAX_REASON_LENGTH,
  MAX_SUBJECT_LENGTH,
  MIN_REASON_LENGTH,
} from '../activities.types.js';

/** The record an activity is about (activities.md §1). */
export class ActivityRecordDto {
  @ApiProperty({ enum: RECORD_TYPES })
  @IsIn(RECORD_TYPES)
  type!: RecordType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string;
}

export class CreateActivityDto {
  @ApiProperty({ enum: ActivityType })
  @IsEnum(ActivityType)
  type!: ActivityType;

  @ApiPropertyOptional({ maxLength: MAX_SUBJECT_LENGTH, nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_SUBJECT_LENGTH)
  subject?: string | null;

  @ApiPropertyOptional({
    maxLength: MAX_BODY_LENGTH,
    nullable: true,
    description: 'Required for a Note',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_BODY_LENGTH)
  body?: string | null;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'When it happened; default now, never in the future',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  occurredAt?: string;

  @ApiProperty({ type: ActivityRecordDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ActivityRecordDto)
  record!: ActivityRecordDto;
}

/** Within 24 hours of logging; the record cannot change. */
export class UpdateActivityDto {
  @ApiPropertyOptional({ enum: ActivityType })
  @IsOptional()
  @IsEnum(ActivityType)
  type?: ActivityType;

  @ApiPropertyOptional({ maxLength: MAX_SUBJECT_LENGTH, nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_SUBJECT_LENGTH)
  subject?: string | null;

  @ApiPropertyOptional({ maxLength: MAX_BODY_LENGTH, nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_BODY_LENGTH)
  body?: string | null;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601({ strict: true })
  occurredAt?: string;
}

export class DeleteActivityDto {
  @ApiPropertyOptional({
    minLength: MIN_REASON_LENGTH,
    maxLength: MAX_REASON_LENGTH,
    description: 'Required when an admin deletes',
  })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MinLength(MIN_REASON_LENGTH)
  @MaxLength(MAX_REASON_LENGTH)
  reason?: string;
}

export class ListActivitiesQueryDto extends PaginationQueryDto {
  @ApiProperty({ enum: RECORD_TYPES })
  @IsIn(RECORD_TYPES)
  recordType!: RecordType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  recordId!: string;

  @ApiPropertyOptional({ enum: ActivityType })
  @IsOptional()
  @IsEnum(ActivityType)
  type?: ActivityType;
}

export class ActivityAuthorDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

export class ActivityRecordRefDto {
  @ApiProperty({ enum: RECORD_TYPES }) type!: RecordType;
  @ApiProperty({ format: 'uuid' }) id!: string;
}

export class ActivityDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ActivityType }) type!: ActivityType;
  @ApiProperty({ nullable: true }) subject!: string | null;
  @ApiProperty({ nullable: true }) body!: string | null;
  @ApiProperty({ format: 'date-time' }) occurredAt!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: ActivityAuthorDto }) loggedBy!: ActivityAuthorDto;
  @ApiProperty({ type: ActivityRecordRefDto, nullable: true })
  record!: ActivityRecordRefDto | null;
  @ApiProperty({ description: "On a deal page: logged on the deal's client" })
  fromClient!: boolean;
  @ApiProperty() canEdit!: boolean;
  @ApiProperty() canDelete!: boolean;
  @ApiProperty({ description: 'Admins delete with a reason' })
  needsReason!: boolean;
  @ApiProperty({
    format: 'date-time',
    description: 'Its author can change it until then',
  })
  editableUntil!: string;
}

export class ActivityPageDto {
  @ApiProperty({ type: [ActivityDto] }) items!: ActivityDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty({ description: 'Whether the user may log on this record' })
  canLog!: boolean;
}
