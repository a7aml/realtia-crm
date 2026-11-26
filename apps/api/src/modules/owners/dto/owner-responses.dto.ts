import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ListingType,
  OwnerType,
  PropertyStatus,
} from '../../../generated/prisma/client.js';
import { MoneyDto } from '../../../common/dto/money.dto.js';

export class OwnerAgentDto {
  @ApiProperty({ format: 'uuid', description: "The agent's user id" })
  id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

class OwnerBaseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: OwnerType }) type!: OwnerType;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) email!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, example: '+6591234567' })
  phone!: string | null;
  @ApiPropertyOptional({ nullable: true, type: OwnerAgentDto })
  agent!: OwnerAgentDto | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class OwnerListItemDto extends OwnerBaseDto {
  @ApiProperty({ description: 'Live (not deleted) properties' })
  propertyCount!: number;
}

export class OwnerListResponseDto {
  @ApiProperty({ type: [OwnerListItemDto] }) items!: OwnerListItemDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class OwnerPropertyDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: PropertyStatus }) status!: PropertyStatus;
  @ApiProperty({ enum: ListingType }) listingType!: ListingType;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
}

export class OwnerDetailDto extends OwnerBaseDto {
  @ApiPropertyOptional({ nullable: true, type: String }) notes!: string | null;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: [OwnerPropertyDto], description: 'Newest first' })
  properties!: OwnerPropertyDto[];
}
