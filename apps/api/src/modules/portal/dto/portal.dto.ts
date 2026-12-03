import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ListingType, PropertyType } from '../../../generated/prisma/client.js';
import { trim } from '../../../common/utils/transforms.js';
import { ImageUrlsDto } from '../../properties/dto/property-responses.dto.js';
import { ClientPreferencesResponseDto } from '../../clients/dto/client-responses.dto.js';
import type { ListingSort } from '../portal.repository.js';

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const SORTS: ListingSort[] = ['newest', 'price-asc', 'price-desc'];
const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export class ListListingsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 12, minimum: 1, maximum: 48 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(48)
  pageSize = 12;

  @ApiPropertyOptional({ enum: ListingType })
  @IsOptional()
  @IsEnum(ListingType)
  listingType?: ListingType;

  @ApiPropertyOptional({ enum: PropertyType })
  @IsOptional()
  @IsEnum(PropertyType)
  propertyType?: PropertyType;

  @ApiPropertyOptional({ example: '800000' })
  @IsOptional()
  @Matches(MONEY, { message: 'minPrice must be an amount' })
  minPrice?: string;

  @ApiPropertyOptional({ example: '2000000' })
  @IsOptional()
  @Matches(MONEY, { message: 'maxPrice must be an amount' })
  maxPrice?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  minBedrooms?: number;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string;

  @ApiPropertyOptional({ enum: SORTS, default: 'newest' })
  @IsIn(SORTS)
  sort: ListingSort = 'newest';
}

class MoneyDto {
  @ApiProperty({ example: '1500000.00' }) amount!: string;
  @ApiProperty({ example: 'SGD' }) currency!: string;
}

export class ListingAgentDto {
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true }) avatarUrl!: string | null;
}

/** A listing as anyone may see it: no owner, no unit number (§2). */
export class ListingCardDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: ListingType }) listingType!: ListingType;
  @ApiProperty({ enum: PropertyType }) propertyType!: PropertyType;
  @ApiProperty({ description: 'False once it is no longer available' })
  available!: boolean;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
  @ApiProperty({ nullable: true }) bedrooms!: number | null;
  @ApiProperty({ nullable: true }) bathrooms!: number | null;
  @ApiProperty({ nullable: true }) sizeSqm!: string | null;
  @ApiProperty({ nullable: true }) district!: string | null;
  @ApiProperty() city!: string;
  @ApiProperty({ description: 'The street, without a unit number' })
  street!: string;
  @ApiProperty({ type: ImageUrlsDto, nullable: true })
  cover!: ImageUrlsDto | null;
  @ApiProperty({ type: ListingAgentDto, nullable: true })
  agent!: ListingAgentDto | null;
}

export class ListingDetailDto extends ListingCardDto {
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ type: [String] }) features!: string[];
  @ApiProperty({ nullable: true }) yearBuilt!: number | null;
  @ApiProperty({ type: [ImageUrlsDto] }) photos!: ImageUrlsDto[];
}

export class ListingPageDto {
  @ApiProperty({ type: [ListingCardDto] }) items!: ListingCardDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class SavedListingDto extends ListingCardDto {
  @ApiProperty({ format: 'date-time' }) savedAt!: string;
}

export class PortalAgentDto {
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ nullable: true }) phone!: string | null;
  @ApiProperty({ nullable: true }) avatarUrl!: string | null;
}

export class PortalMeDto {
  @ApiProperty({ format: 'uuid' }) clientId!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiProperty({ type: PortalAgentDto, nullable: true })
  agent!: PortalAgentDto | null;
}

export class ClientViewingDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiProperty() durationMinutes!: number;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true }) cancelReason!: string | null;
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty({ nullable: true }) propertyDistrict!: string | null;
  @ApiProperty() agentName!: string;
  @ApiProperty({ description: 'Requested or confirmed, not started yet' })
  canCancel!: boolean;
}

export class RequestViewingDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  propertyId!: string;

  @ApiProperty({
    example: '2026-12-10T10:30:00+08:00',
    description: 'ISO 8601 with an offset',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && ISO_WITH_OFFSET.test(value)
      ? new Date(value)
      : value,
  )
  @IsDate({ message: 'scheduledAt must be a date-time with its time zone' })
  scheduledAt!: Date;
}

export class CancelViewingDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class HomeDealDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() stage!: string;
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() propertyTitle!: string;
}

export class PortalHomeDto {
  @ApiProperty({ type: PortalMeDto }) me!: PortalMeDto;
  @ApiProperty({ type: [ClientViewingDto] })
  nextViewings!: ClientViewingDto[];
  @ApiProperty({ type: [HomeDealDto] }) deals!: HomeDealDto[];
  @ApiProperty() unreadMessages!: number;
  @ApiProperty() savedCount!: number;
  @ApiProperty({ type: [ListingCardDto] }) matches!: ListingCardDto[];
  @ApiProperty({ description: 'False until preferences are set' })
  hasPreferences!: boolean;
}

export class PortalPreferencesDto {
  @ApiProperty({ type: ClientPreferencesResponseDto, nullable: true })
  preferences!: ClientPreferencesResponseDto | null;
}

export class SavedOfClientDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'date-time' }) savedAt!: string;
}

export class ClientDealItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() stage!: string;
  @ApiProperty() dealType!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty({ nullable: true }) propertyDistrict!: string | null;
}

export class ClientOfferDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['CLIENT', 'OWNER'] }) madeBy!: string;
  @ApiProperty({ type: MoneyDto }) amount!: MoneyDto;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true }) conditions!: string | null;
  @ApiProperty({ format: 'date-time', nullable: true })
  expiresAt!: string | null;
  @ApiProperty({ format: 'date-time', nullable: true })
  respondedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class ClientContractDto {
  @ApiProperty() type!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
  @ApiProperty({ type: MoneyDto, nullable: true }) deposit!: MoneyDto | null;
  @ApiProperty({ format: 'date-time' }) startDate!: string;
  @ApiProperty({ format: 'date-time', nullable: true }) endDate!: string | null;
  @ApiProperty({ format: 'date-time', nullable: true }) signedAt!:
    string | null;
  @ApiProperty({ description: 'A signed PDF can be downloaded' })
  hasDocument!: boolean;
}

export class ClientDealDto extends ClientDealItemDto {
  @ApiProperty({ type: MoneyDto }) listingPrice!: MoneyDto;
  @ApiProperty() agentName!: string;
  @ApiProperty({ type: [ClientOfferDto] }) offers!: ClientOfferDto[];
  @ApiProperty({ type: ClientContractDto, nullable: true })
  contract!: ClientContractDto | null;
}

export class DocumentLinkResponseDto {
  @ApiProperty({ description: 'Works for 5 minutes' }) url!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}

/** Client uploads: Identity, Financial or Other (client-portal.md §3). */
export const CLIENT_DOCUMENT_TYPES = [
  'IDENTITY',
  'FINANCIAL',
  'OTHER',
] as const;

export class ClientUploadDto {
  @ApiProperty({ enum: CLIENT_DOCUMENT_TYPES })
  @IsIn(CLIENT_DOCUMENT_TYPES)
  type!: (typeof CLIENT_DOCUMENT_TYPES)[number];
}

export class ClientDocumentResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() fileName!: string;
  @ApiProperty() format!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty() uploadedBy!: string;
  @ApiProperty() byYou!: boolean;
  @ApiProperty() contractFile!: boolean;
  @ApiProperty({ nullable: true }) about!: string | null;
}
