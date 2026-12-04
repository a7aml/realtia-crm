import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { MoneyDto } from '../../../common/dto/money.dto.js';
import { ImageUrlsDto } from '../../properties/dto/property-responses.dto.js';
import {
  ClientContractDto,
  ClientOfferDto,
  PortalAgentDto,
} from '../../portal/dto/portal.dto.js';

export class OwnerMeDto {
  @ApiProperty({ format: 'uuid' }) ownerId!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiProperty({ type: PortalAgentDto, nullable: true })
  agent!: PortalAgentDto | null;
}

/** One of the owner's properties, in a list (owner-portal.md §2). */
export class OwnerPropertyCardDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() listingType!: string;
  @ApiProperty() propertyType!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
  @ApiProperty({ nullable: true }) bedrooms!: number | null;
  @ApiProperty({ nullable: true }) bathrooms!: number | null;
  @ApiProperty({ nullable: true }) sizeSqm!: string | null;
  @ApiProperty({ description: 'The full address: it is theirs' })
  addressLine!: string;
  @ApiProperty({ nullable: true }) district!: string | null;
  @ApiProperty() city!: string;
  @ApiProperty({ type: ImageUrlsDto, nullable: true })
  cover!: ImageUrlsDto | null;
  @ApiProperty() upcomingViewings!: number;
  @ApiProperty() openDeals!: number;
}

export class OwnerViewingDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiProperty() durationMinutes!: number;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty() agentName!: string;
}

/** A deal on their property: never the client, commission or notes (§1). */
export class OwnerDealDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ description: 'SALE: a buyer; RENT: a tenant' })
  dealType!: string;
  @ApiProperty() stage!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: [ClientOfferDto] }) offers!: ClientOfferDto[];
  @ApiProperty({ type: ClientContractDto, nullable: true })
  contract!: ClientContractDto | null;
}

export class OwnerListingAgentDto {
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ nullable: true }) phone!: string | null;
  @ApiProperty({ nullable: true }) avatarUrl!: string | null;
}

export class OwnerPropertyDto extends OwnerPropertyCardDto {
  @ApiProperty({ nullable: true }) description!: string | null;
  @ApiProperty({ nullable: true }) postalCode!: string | null;
  @ApiProperty({ nullable: true }) yearBuilt!: number | null;
  @ApiProperty({ type: [ImageUrlsDto] }) photos!: ImageUrlsDto[];
  @ApiProperty({ type: OwnerListingAgentDto, nullable: true })
  agent!: OwnerListingAgentDto | null;
  @ApiProperty({ type: [OwnerViewingDto] }) viewings!: OwnerViewingDto[];
  @ApiProperty({ type: [OwnerDealDto] }) deals!: OwnerDealDto[];
}

export class OwnerPendingOfferDto {
  @ApiProperty({ format: 'uuid' }) dealId!: string;
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty({ enum: ['CLIENT', 'OWNER'] }) madeBy!: string;
  @ApiProperty() dealType!: string;
  @ApiProperty({ type: MoneyDto }) amount!: MoneyDto;
  @ApiProperty({ format: 'date-time', nullable: true })
  expiresAt!: string | null;
}

export class OwnerEndingContractDto {
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty({ format: 'date-time' }) endDate!: string;
}

export class OwnerHomeDto {
  @ApiProperty({ type: OwnerMeDto }) me!: OwnerMeDto;
  @ApiProperty({ type: [OwnerPropertyCardDto] })
  properties!: OwnerPropertyCardDto[];
  @ApiProperty({ type: [OwnerViewingDto] }) nextViewings!: OwnerViewingDto[];
  @ApiProperty({ type: [OwnerPendingOfferDto] })
  pendingOffers!: OwnerPendingOfferDto[];
  @ApiProperty({ type: [OwnerEndingContractDto] })
  endingContracts!: OwnerEndingContractDto[];
  @ApiProperty() unreadMessages!: number;
}

/** Owner uploads (owner-portal.md decisions): never Contract. */
export const OWNER_DOCUMENT_TYPES = [
  'IDENTITY',
  'TITLE_DEED',
  'FLOOR_PLAN',
  'FINANCIAL',
  'OTHER',
] as const;

export class OwnerUploadDto {
  @ApiProperty({ enum: OWNER_DOCUMENT_TYPES })
  @IsIn(OWNER_DOCUMENT_TYPES)
  type!: (typeof OWNER_DOCUMENT_TYPES)[number];

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'One of their properties; none: their own record',
  })
  @IsOptional()
  @IsUUID()
  propertyId?: string;
}

export class OwnerDocumentResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() type!: string;
  @ApiProperty() fileName!: string;
  @ApiProperty() format!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty() uploadedBy!: string;
  @ApiProperty() byYou!: boolean;
  @ApiProperty() contractFile!: boolean;
  @ApiProperty({ format: 'uuid', nullable: true }) propertyId!: string | null;
  @ApiProperty({ nullable: true }) propertyTitle!: string | null;
}
