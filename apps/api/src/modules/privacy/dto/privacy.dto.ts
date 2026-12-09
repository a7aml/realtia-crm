import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import {
  PrivacyRequestKind,
  PrivacyRequestStatus,
} from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';

export const RECORD_TYPES = ['CLIENT', 'OWNER'] as const;
export type PrivacyRecordType = (typeof RECORD_TYPES)[number];

/** A request as the portal user sees it (their own record only). */
export class MyPrivacyRequestDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: PrivacyRequestKind }) kind!: PrivacyRequestKind;
  @ApiProperty({ enum: PrivacyRequestStatus }) status!: PrivacyRequestStatus;
  @ApiProperty({ type: String, nullable: true })
  refusalReason!: string | null;
  @ApiProperty({ description: 'True when the copy can be downloaded now' })
  downloadable!: boolean;
  @ApiProperty({ type: String, nullable: true, description: 'Copy deleted at' })
  fileExpiresAt!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) completedAt!: string | null;
}

/** A request in the admin list. */
export class PrivacyRequestDto extends OmitType(MyPrivacyRequestDto, [
  'downloadable',
]) {
  @ApiProperty({ enum: RECORD_TYPES }) recordType!: PrivacyRecordType;
  @ApiProperty({ format: 'uuid' }) recordId!: string;
  @ApiProperty({ example: 'Jane Tan' }) personName!: string;
  @ApiProperty({ type: String, nullable: true }) requestedByName!:
    string | null;
  @ApiProperty({ type: String, nullable: true }) handledByName!: string | null;
  @ApiProperty() dueAt!: string;
  @ApiProperty({ description: 'Still open past its due date' })
  overdue!: boolean;
  @ApiProperty() downloadable!: boolean;
}

export class PrivacyRequestPageDto {
  @ApiProperty({ type: [PrivacyRequestDto] }) items!: PrivacyRequestDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class PrivacyCountDto {
  @ApiProperty({ example: 'documents' }) item!: string;
  @ApiProperty() count!: number;
}

export class PrivacyBlockerDto {
  @ApiProperty({ enum: ['DEAL', 'CONTRACT', 'PROPERTY'] })
  kind!: 'DEAL' | 'CONTRACT' | 'PROPERTY';
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Open deal on 12 Orchard Rd (NEGOTIATION)' })
  label!: string;
}

/** pdpa.md §3: what an erasure would remove, keep, and what blocks it. */
export class ErasurePreviewDto {
  @ApiProperty() hasLogin!: boolean;
  @ApiProperty({ type: [PrivacyCountDto] }) erased!: PrivacyCountDto[];
  @ApiProperty({ type: [PrivacyCountDto] }) kept!: PrivacyCountDto[];
  @ApiProperty({ type: [PrivacyBlockerDto] }) blockers!: PrivacyBlockerDto[];
}

export class PrivacyRequestDetailDto extends PrivacyRequestDto {
  @ApiProperty({
    type: ErasurePreviewDto,
    nullable: true,
    description: 'Open erasure requests only',
  })
  preview!: ErasurePreviewDto | null;
}

export class PrivacyDownloadDto {
  @ApiProperty({ description: 'Signed link, valid for 5 minutes' })
  url!: string;
  @ApiProperty() expiresAt!: string;
}

export class RequestErasureDto {
  @ApiProperty({ description: 'The account email, typed to confirm' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;
}

export class ApproveErasureDto {
  @ApiProperty({ description: "The person's name, typed to confirm" })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(201)
  name!: string;
}

export class RefuseRequestDto {
  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

/** pdpa.md §2–3: a request the admin records for someone. */
export class CreatePrivacyRequestDto {
  @ApiProperty({ enum: PrivacyRequestKind })
  @IsIn(Object.values(PrivacyRequestKind))
  kind!: PrivacyRequestKind;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Exactly one of the two',
  })
  @ValidateIf((input: CreatePrivacyRequestDto) => !input.ownerId)
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((input: CreatePrivacyRequestDto) => !input.clientId)
  @IsUUID()
  ownerId?: string;
}

export class ListPrivacyRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PrivacyRequestStatus })
  @IsOptional()
  @IsIn(Object.values(PrivacyRequestStatus))
  status?: PrivacyRequestStatus;

  @ApiPropertyOptional({ enum: PrivacyRequestKind })
  @IsOptional()
  @IsIn(Object.values(PrivacyRequestKind))
  kind?: PrivacyRequestKind;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}
