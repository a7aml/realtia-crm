import {
  ApiProperty,
  IntersectionType,
  OmitType,
  PickType,
} from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { AuditLogFiltersDto } from '../../audit-log/dto/audit-log.dto.js';
import { ReportFiltersDto } from '../../reports/dto/report-query.dto.js';
import { EXPORT_TYPES, type ExportType } from '../export-types.js';

/**
 * "Export CSV": the report (or the audit log) and its current filters. The
 * audit filters are accepted only for the audit log, the agent and deal
 * type filters only for reports.
 */
export class CreateExportDto extends IntersectionType(
  // The period comes from the audit log's list, which adds "all-time"; a
  // report export with it is refused by the report's own period check.
  OmitType(ReportFiltersDto, ['period']),
  PickType(AuditLogFiltersDto, [
    'period',
    'actorId',
    'entityType',
    'action',
    'entityId',
  ]),
) {
  @ApiProperty({ enum: EXPORT_TYPES })
  @IsIn(EXPORT_TYPES)
  reportType!: ExportType;
}
