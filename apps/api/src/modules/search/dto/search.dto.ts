import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { trim } from '../../../common/utils/transforms.js';

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;

export class SearchQueryDto {
  @ApiProperty({ minLength: MIN_QUERY_LENGTH, maxLength: MAX_QUERY_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(MIN_QUERY_LENGTH)
  @MaxLength(MAX_QUERY_LENGTH)
  q!: string;
}

class MoneyDto {
  @ApiProperty({ example: '1500000.00' }) amount!: string;
  @ApiProperty({ example: 'SGD' }) currency!: string;
}

export class ClientHitDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ nullable: true, description: 'Admins only' })
  agentName!: string | null;
}

export class OwnerHitDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() propertyCount!: number;
  @ApiProperty({ nullable: true, description: 'Admins only' })
  agentName!: string | null;
}

export class PropertyHitDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() status!: string;
  @ApiProperty() listingType!: string;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
  @ApiProperty({ description: "Another agent's shared listing" })
  shared!: boolean;
}

export class DealHitDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty() clientName!: string;
  @ApiProperty() stage!: string;
}

class ClientGroupDto {
  @ApiProperty({ type: [ClientHitDto] }) items!: ClientHitDto[];
  @ApiProperty() total!: number;
}
class OwnerGroupDto {
  @ApiProperty({ type: [OwnerHitDto] }) items!: OwnerHitDto[];
  @ApiProperty() total!: number;
}
class PropertyGroupDto {
  @ApiProperty({ type: [PropertyHitDto] }) items!: PropertyHitDto[];
  @ApiProperty() total!: number;
}
class DealGroupDto {
  @ApiProperty({ type: [DealHitDto] }) items!: DealHitDto[];
  @ApiProperty() total!: number;
}

/** Up to 5 per type, best first, with how many match in all (§1). */
export class SearchResultDto {
  @ApiProperty({ type: ClientGroupDto }) clients!: ClientGroupDto;
  @ApiProperty({ type: OwnerGroupDto }) owners!: OwnerGroupDto;
  @ApiProperty({ type: PropertyGroupDto }) properties!: PropertyGroupDto;
  @ApiProperty({ type: DealGroupDto }) deals!: DealGroupDto;
}
