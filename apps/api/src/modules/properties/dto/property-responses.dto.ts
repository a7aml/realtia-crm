import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ListingType,
  PropertyStatus,
  PropertyType,
} from '../../../generated/prisma/client.js';
import { MoneyDto } from '../../../common/dto/money.dto.js';

export class PropertyAgentDto {
  @ApiProperty({ format: 'uuid', description: "The agent's user id" })
  id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

/** Signed delivery URLs, resized; never the original file. */
export class ImageUrlsDto {
  @ApiProperty() thumbnail!: string;
  @ApiProperty() medium!: string;
  @ApiProperty() large!: string;
}

export class PropertyPhotoDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() isCover!: boolean;
  @ApiProperty({ type: ImageUrlsDto }) urls!: ImageUrlsDto;
}

class PropertyBaseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: PropertyStatus }) status!: PropertyStatus;
  @ApiProperty({ enum: ListingType }) listingType!: ListingType;
  @ApiProperty({ enum: PropertyType }) propertyType!: PropertyType;
  @ApiProperty({ type: MoneyDto, description: 'Rent: per month' })
  price!: MoneyDto;
  @ApiProperty() city!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) district!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) bedrooms!:
    number | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) bathrooms!:
    number | null;
  @ApiPropertyOptional({ nullable: true, type: String, example: '120.50' })
  sizeSqm!: string | null;
  @ApiPropertyOptional({ nullable: true, type: PropertyAgentDto })
  agent!: PropertyAgentDto | null;
  @ApiProperty({ description: "True when it is the signed-in agent's listing" })
  isMine!: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class PropertyListItemDto extends PropertyBaseDto {
  @ApiPropertyOptional({ nullable: true, type: ImageUrlsDto })
  cover!: ImageUrlsDto | null;
}

export class PropertyListResponseDto {
  @ApiProperty({ type: [PropertyListItemDto] }) items!: PropertyListItemDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class PropertyOwnerDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) email!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) phone!: string | null;
}

export class PropertyDetailDto extends PropertyBaseDto {
  @ApiPropertyOptional({ nullable: true, type: String }) description!:
    string | null;
  @ApiProperty() addressLine!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) postalCode!:
    string | null;
  @ApiProperty() country!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) latitude!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) longitude!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) yearBuilt!:
    number | null;
  @ApiProperty({ type: [String] }) features!: string[];
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  publishedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiPropertyOptional({
    nullable: true,
    type: PropertyOwnerDto,
    description:
      'Only for the listing agent and admins (shared listings: null)',
  })
  owner!: PropertyOwnerDto | null;
  @ApiProperty({ type: [PropertyPhotoDto] }) photos!: PropertyPhotoDto[];
  @ApiProperty({
    enum: PropertyStatus,
    isArray: true,
    description: 'Statuses the signed-in agent may move this listing to',
  })
  nextStatuses!: PropertyStatus[];
}

export class UploadTicketDto {
  @ApiProperty() uploadUrl!: string;
  @ApiProperty() storageKey!: string;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    description: 'Send every field with the file (multipart/form-data)',
  })
  fields!: Record<string, string>;
  @ApiProperty({ description: 'Unix seconds' }) expiresAt!: number;
}

export class DistrictListDto {
  @ApiProperty({ type: [String] }) districts!: string[];
}
