import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserStatus } from '../../../generated/prisma/client.js';

/** Money as a decimal string with its currency (never a float). */
export class MoneyDto {
  @ApiProperty({ example: '1250000.00' }) amount!: string;
  @ApiProperty({ example: 'SGD' }) currency!: string;
}

class AgentBaseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiProperty() email!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) phone!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) licenseNumber!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String, example: '2.50' })
  commissionRate!: string | null;
  @ApiProperty({ enum: UserStatus }) status!: UserStatus;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  lastLoginAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class AgentListItemDto extends AgentBaseDto {
  @ApiProperty() activeDeals!: number;
  @ApiProperty({ type: MoneyDto }) wonThisMonth!: MoneyDto;
}

export class AgentListResponseDto {
  @ApiProperty({ type: [AgentListItemDto] }) items!: AgentListItemDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

class CountAndValueDto {
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
}

export class AgentStatsDto {
  @ApiProperty() activeClients!: number;
  @ApiProperty() activeDeals!: number;
  @ApiProperty({ type: CountAndValueDto }) wonThisMonth!: CountAndValueDto;
  @ApiProperty({ type: CountAndValueDto }) wonThisYear!: CountAndValueDto;
  @ApiProperty({ type: CountAndValueDto })
  pendingCommissions!: CountAndValueDto;
}

export class AgentDetailDto extends AgentBaseDto {
  @ApiProperty() mustChangePassword!: boolean;
  @ApiProperty({ type: AgentStatsDto }) stats!: AgentStatsDto;
}

export class AgentWithPasswordDto {
  @ApiProperty({ type: AgentDetailDto }) agent!: AgentDetailDto;
  @ApiProperty({ description: 'Shown once. Never stored or logged.' })
  temporaryPassword!: string;
}

export class TemporaryPasswordDto {
  @ApiProperty({ description: 'Shown once. Never stored or logged.' })
  temporaryPassword!: string;
}

export class OpenRecordsDto {
  @ApiProperty() clients!: number;
  @ApiProperty() owners!: number;
  @ApiProperty() properties!: number;
  @ApiProperty() deals!: number;
}
