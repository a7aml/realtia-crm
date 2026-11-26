import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ClientIntent,
  ClientStatus,
  ListingType,
  PropertyType,
} from '../../../generated/prisma/client.js';

export class ClientAgentDto {
  @ApiProperty({ format: 'uuid', description: "The agent's user id" })
  id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

export class LeadSourceRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

class ClientBaseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) email!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String, example: '+6591234567' })
  phone!: string | null;
  @ApiProperty({ enum: ClientIntent }) intent!: ClientIntent;
  @ApiProperty({ enum: ClientStatus }) status!: ClientStatus;
  @ApiPropertyOptional({ nullable: true, type: ClientAgentDto })
  agent!: ClientAgentDto | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class ClientListItemDto extends ClientBaseDto {
  @ApiPropertyOptional({ nullable: true, type: String })
  leadSourceName!: string | null;
}

export class ClientListResponseDto {
  @ApiProperty({ type: [ClientListItemDto] }) items!: ClientListItemDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class ClientPreferencesResponseDto {
  @ApiPropertyOptional({ enum: ListingType, nullable: true })
  listingType!: ListingType | null;
  @ApiPropertyOptional({ nullable: true, type: String }) minBudget!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) maxBudget!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) currency!:
    string | null;
  @ApiProperty({ enum: PropertyType, isArray: true })
  propertyTypes!: PropertyType[];
  @ApiProperty({ type: [String] }) areas!: string[];
  @ApiPropertyOptional({ nullable: true, type: Number }) minBedrooms!:
    number | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) maxBedrooms!:
    number | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) minBathrooms!:
    number | null;
  @ApiPropertyOptional({ nullable: true, type: String }) minSizeSqm!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) maxSizeSqm!:
    string | null;
  @ApiProperty({ type: [String] }) mustHaves!: string[];
  @ApiPropertyOptional({ nullable: true, type: String, example: '2027-03-01' })
  moveInDate!: string | null;
}

export class ClientDetailDto extends ClientBaseDto {
  @ApiPropertyOptional({ nullable: true, type: String }) lostReason!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) notes!: string | null;
  @ApiPropertyOptional({ nullable: true, type: LeadSourceRefDto })
  leadSource!: LeadSourceRefDto | null;
  @ApiProperty({ description: 'The client has a portal login' })
  hasPortalAccount!: boolean;
  @ApiPropertyOptional({ nullable: true, type: ClientPreferencesResponseDto })
  preferences!: ClientPreferencesResponseDto | null;
  @ApiProperty({
    enum: ClientStatus,
    isArray: true,
    description: 'Statuses the signed-in agent may move this client to',
  })
  nextStatuses!: ClientStatus[];
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}
