import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { ReportFiltersDto } from '../../reports/dto/report-query.dto.js';
import { REPORT_TYPES, type ReportType } from '../../reports/report-tables.js';

/** "Export CSV" on a report table: the report and its current filters. */
export class CreateExportDto extends ReportFiltersDto {
  @ApiProperty({ enum: REPORT_TYPES })
  @IsIn(REPORT_TYPES)
  reportType!: ReportType;
}
