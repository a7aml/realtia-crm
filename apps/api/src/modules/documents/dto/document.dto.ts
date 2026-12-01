import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { DocumentType } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import {
  DOCUMENT_FORMATS,
  type DocumentFormat,
} from '../../../common/storage/storage.constants.js';
import { trim } from '../../../common/utils/transforms.js';
import {
  MAX_FILE_NAME_LENGTH,
  RECORD_TYPES,
  type RecordType,
} from '../documents.types.js';

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The form fields sent with the file (multipart). */
export class UploadDocumentDto {
  @ApiProperty({ enum: DocumentType })
  @IsEnum(DocumentType)
  type!: DocumentType;

  @ApiProperty({ enum: RECORD_TYPES })
  @IsIn(RECORD_TYPES)
  recordType!: RecordType;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  recordId!: string;
}

export class UpdateDocumentDto {
  @ApiPropertyOptional({
    maxLength: MAX_FILE_NAME_LENGTH,
    description: 'The extension is kept',
  })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_FILE_NAME_LENGTH)
  fileName?: string;

  @ApiPropertyOptional({ enum: DocumentType })
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;
}

export class ListDocumentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: RECORD_TYPES,
    description: 'With recordId: one record. Alone: a filter.',
  })
  @ValidateIf((dto: ListDocumentsQueryDto) => dto.recordId !== undefined)
  @IsIn(RECORD_TYPES)
  recordType?: RecordType;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "One record's documents",
  })
  @IsOptional()
  @IsUUID()
  recordId?: string;

  @ApiPropertyOptional({ enum: DocumentType })
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: the record's agent (user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  uploadedById?: string;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Uploaded on or after',
  })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'from must be a date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Uploaded on or before',
  })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'to must be a date (YYYY-MM-DD)' })
  to?: string;

  @ApiPropertyOptional({ description: 'File name contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Admins only: deleted documents that can still be restored',
  })
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  deleted = false;
}

export class DocumentPersonDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

export class DocumentRecordDto {
  @ApiProperty({ enum: RECORD_TYPES }) type!: RecordType;
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() label!: string;
}

export class DocumentDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: DocumentType }) type!: DocumentType;
  @ApiProperty() fileName!: string;
  @ApiProperty({ enum: DOCUMENT_FORMATS }) format!: DocumentFormat;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ description: 'Identity, title deed or financial' })
  sensitive!: boolean;
  @ApiProperty({ description: 'A signed contract PDF (managed in Contracts)' })
  contractFile!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time', nullable: true })
  deletedAt!: string | null;
  @ApiProperty({ type: DocumentPersonDto }) uploadedBy!: DocumentPersonDto;
  @ApiProperty({ type: DocumentRecordDto, nullable: true })
  record!: DocumentRecordDto | null;
  @ApiProperty({
    type: DocumentPersonDto,
    nullable: true,
    description: "The record's agent",
  })
  agent!: DocumentPersonDto | null;
  @ApiProperty({ description: 'Rename, change type and delete' })
  canEdit!: boolean;
  @ApiProperty() canRestore!: boolean;
}

export class DocumentPageDto {
  @ApiProperty({ type: [DocumentDto] }) items!: DocumentDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty({
    nullable: true,
    description: "On one record's page: whether the user may upload to it",
  })
  canUpload!: boolean | null;
}

export class DocumentLinkDto {
  @ApiProperty({ description: 'Signed download link; works for 5 minutes' })
  url!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}
