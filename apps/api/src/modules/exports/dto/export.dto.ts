import { ApiProperty } from '@nestjs/swagger';
import { ExportStatus } from '../../../generated/prisma/client.js';

export class ExportDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'sales' }) reportType!: string;
  @ApiProperty({
    description:
      'The filters as requested (period, from, to, agentId, dealType)',
    type: Object,
  })
  filters!: Record<string, string>;
  @ApiProperty({ enum: ExportStatus }) status!: ExportStatus;
  @ApiProperty({ type: Number, nullable: true }) rowCount!: number | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Error code when FAILED, e.g. EXPORT_TOO_LARGE',
  })
  error!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) completedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'When the file is deleted',
  })
  expiresAt!: string | null;
}

export class ExportDownloadDto {
  @ApiProperty({ description: 'Signed link, valid for 5 minutes' })
  url!: string;
  @ApiProperty() expiresAt!: string;
}
