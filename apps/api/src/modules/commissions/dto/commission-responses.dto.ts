import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CommissionBasis,
  CommissionCancelReason,
  CommissionStatus,
  ListingType,
} from '../../../generated/prisma/client.js';
import { MoneyDto } from '../../../common/dto/money.dto.js';

class PersonRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

class CommissionDealDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ListingType }) dealType!: ListingType;
  @ApiPropertyOptional({ type: MoneyDto, nullable: true })
  finalValue!: MoneyDto | null;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty({ format: 'uuid' }) propertyId!: string;
  @ApiProperty() clientName!: string;
}

export class CommissionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: CommissionStatus }) status!: CommissionStatus;
  @ApiProperty({ type: MoneyDto }) amount!: MoneyDto;
  @ApiPropertyOptional({ nullable: true, type: String, example: '2.00' })
  rate!: string | null;
  @ApiPropertyOptional({ enum: CommissionBasis, nullable: true })
  basis!: CommissionBasis | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  wonAt!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  approvedAt!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  paidAt!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String })
  paymentReference!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  cancelledAt!: string | null;
  @ApiPropertyOptional({ enum: CommissionCancelReason, nullable: true })
  cancelReason!: CommissionCancelReason | null;
  @ApiPropertyOptional({ nullable: true, type: String })
  cancelNote!: string | null;
  @ApiProperty({ type: PersonRefDto, description: 'The agent user id' })
  agent!: PersonRefDto;
  @ApiProperty({ type: CommissionDealDto }) deal!: CommissionDealDto;
  @ApiProperty({
    enum: CommissionStatus,
    isArray: true,
    description: 'Statuses an admin may move it to now (empty for agents)',
  })
  nextStatuses!: CommissionStatus[];
  @ApiProperty({ description: 'An admin may adjust the amount now' })
  canAdjust!: boolean;
}

export class CommissionListResponseDto {
  @ApiProperty({ type: [CommissionDto] }) items!: CommissionDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class StatusTotalDto {
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto, description: 'In the agency currency' })
  amount!: MoneyDto;
}

export class CommissionTotalsDto {
  @ApiProperty({ type: StatusTotalDto }) pending!: StatusTotalDto;
  @ApiProperty({ type: StatusTotalDto }) approved!: StatusTotalDto;
  @ApiProperty({ type: StatusTotalDto }) paid!: StatusTotalDto;
  @ApiProperty({ type: StatusTotalDto }) cancelled!: StatusTotalDto;
}

class AdjustmentDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: MoneyDto }) oldAmount!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) newAmount!: MoneyDto;
  @ApiProperty() reason!: string;
  @ApiProperty({ format: 'date-time' }) adjustedAt!: string;
  @ApiPropertyOptional({ type: PersonRefDto, nullable: true })
  adjustedBy!: PersonRefDto | null;
}

class HistoryEntryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    example: 'commission.approved',
    description: 'created, approved, paid, adjusted or cancelled',
  })
  action!: string;
  @ApiProperty({ format: 'date-time' }) at!: string;
  @ApiPropertyOptional({
    type: PersonRefDto,
    nullable: true,
    description: 'Null for the system',
  })
  by!: PersonRefDto | null;
}

export class CommissionDetailDto extends CommissionDto {
  @ApiProperty({ type: [AdjustmentDto] }) adjustments!: AdjustmentDto[];
  @ApiProperty({ type: [HistoryEntryDto] }) history!: HistoryEntryDto[];
}

export class CommissionBatchDto {
  @ApiProperty({ type: [CommissionDto] }) items!: CommissionDto[];
}
