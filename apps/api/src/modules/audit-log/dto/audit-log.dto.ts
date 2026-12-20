import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { AuditSource } from '../../../generated/prisma/client.js';
import type { PeriodPreset } from '../../../common/time/agency-period.js';
import { REPORT_PERIODS } from '../../reports/dto/report-query.dto.js';
import { SYSTEM_ACTOR } from '../audit-log.repository.js';

/** Record types written to the audit log (a closed list). */
export const AUDIT_ENTITY_TYPES = [
  'Client',
  'Owner',
  'Property',
  'Deal',
  'Offer',
  'Contract',
  'Commission',
  'Viewing',
  'User',
  'LeadSource',
  'Document',
  'Task',
  'Activity',
  'Conversation',
  'Reassignment',
  'AgencySettings',
  'PrivacyRequest',
  'export',
] as const;

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The report periods, plus "all-time" for a record's whole history. */
export const AUDIT_PERIODS = [...REPORT_PERIODS, 'all-time'] as const;
export type AuditPeriod = PeriodPreset | 'all-time';
const ACTION = /^[a-z_]+\.[a-z_]+$/;

/** The audit log's filters (audit-log.md §4); also stored on exports. */
export class AuditLogFiltersDto {
  @ApiPropertyOptional({ enum: AUDIT_PERIODS, default: 'this-month' })
  @IsOptional()
  @IsIn(AUDIT_PERIODS)
  period: AuditPeriod = 'this-month';

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'from must be a date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Inclusive' })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'to must be a date (YYYY-MM-DD)' })
  to?: string;

  @ApiPropertyOptional({ description: 'A user id, or "system"' })
  @IsOptional()
  @ValidateIf((dto: AuditLogFiltersDto) => dto.actorId !== SYSTEM_ACTOR)
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ enum: AUDIT_ENTITY_TYPES })
  @IsOptional()
  @IsIn(AUDIT_ENTITY_TYPES)
  entityType?: string;

  @ApiPropertyOptional({ example: 'deal.won' })
  @IsOptional()
  @MaxLength(100)
  @Matches(ACTION, { message: 'action must look like "deal.won"' })
  action?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'One record; a deal also shows its offers, contract and commission',
  })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({
    enum: AuditSource,
    description: 'By the user, or via the AI assistant',
  })
  @IsOptional()
  @IsEnum(AuditSource)
  source?: AuditSource;
}

export class AuditLogQueryDto extends AuditLogFiltersDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'The last row id seen' })
  @IsOptional()
  @IsUUID()
  after?: string;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class AuditActorDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() role!: string;
}

export class AuditRecordDto {
  @ApiProperty({ type: String, nullable: true }) name!: string | null;
  @ApiProperty({ description: 'False when deleted' }) exists!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The deal page that shows this record',
  })
  dealId!: string | null;
}

export class AuditEntryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty({
    type: AuditActorDto,
    nullable: true,
    description: 'Null: System',
  })
  actor!: AuditActorDto | null;
  @ApiProperty({ example: 'deal.won' }) action!: string;
  @ApiProperty() entityType!: string;
  @ApiProperty({ type: String, nullable: true }) entityId!: string | null;
  @ApiProperty({ type: AuditRecordDto, nullable: true })
  record!: AuditRecordDto | null;
  @ApiProperty({ type: Object, nullable: true }) before!: Record<
    string,
    unknown
  > | null;
  @ApiProperty({ type: Object, nullable: true }) after!: Record<
    string,
    unknown
  > | null;
  @ApiProperty({ type: String, nullable: true }) ipAddress!: string | null;
  @ApiProperty({ type: String, nullable: true }) requestId!: string | null;
  @ApiProperty({ enum: AuditSource }) source!: AuditSource;
}

export class AuditLogPageDto {
  @ApiProperty({ type: [AuditEntryDto] }) items!: AuditEntryDto[];
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Pass as "after" for the next page; null at the end',
  })
  nextCursor!: string | null;
}
