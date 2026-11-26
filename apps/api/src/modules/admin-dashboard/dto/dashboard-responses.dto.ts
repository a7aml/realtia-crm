import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MoneyDto } from '../../agents/dto/agent-responses.dto.js';

export class PeriodDto {
  @ApiProperty({ format: 'date-time' }) start!: string;
  @ApiProperty({ format: 'date-time', description: 'Exclusive' }) end!: string;
  @ApiProperty({ format: 'date-time' }) previousStart!: string;
  @ApiProperty({ format: 'date-time' }) previousEnd!: string;
}

class RevenueKpiDto {
  @ApiProperty({ type: MoneyDto }) total!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) sale!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) rent!: MoneyDto;
  @ApiProperty({ type: MoneyDto }) previousTotal!: MoneyDto;
  @ApiPropertyOptional({ nullable: true, type: Number }) changePercent!:
    number | null;
}

class PipelineKpiDto {
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
  @ApiProperty() count!: number;
}

class WinRateKpiDto {
  @ApiPropertyOptional({ nullable: true, type: Number, description: '0–1' })
  rate!: number | null;
  @ApiProperty() won!: number;
  @ApiProperty() lost!: number;
  @ApiPropertyOptional({ nullable: true, type: Number }) previousRate!:
    number | null;
  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    description: 'Percentage points',
  })
  changePoints!: number | null;
}

class CountKpiDto {
  @ApiProperty() count!: number;
}

class NewClientsKpiDto extends CountKpiDto {
  @ApiProperty() previousCount!: number;
  @ApiPropertyOptional({ nullable: true, type: Number }) changePercent!:
    number | null;
}

export class DashboardKpisDto {
  @ApiProperty({ type: PeriodDto }) period!: PeriodDto;
  @ApiProperty({ type: RevenueKpiDto }) revenue!: RevenueKpiDto;
  @ApiProperty({
    type: PipelineKpiDto,
    description: 'Current open deals (no comparison)',
  })
  pipeline!: PipelineKpiDto;
  @ApiProperty({ type: WinRateKpiDto }) winRate!: WinRateKpiDto;
  @ApiProperty({
    type: CountKpiDto,
    description: 'Current count (no comparison)',
  })
  activeAgents!: CountKpiDto;
  @ApiProperty({ type: NewClientsKpiDto }) newClients!: NewClientsKpiDto;
}

export class StageTotalDto {
  @ApiProperty({ enum: ['NEW', 'VIEWING', 'OFFER', 'NEGOTIATION', 'CONTRACT'] })
  stage!: string;
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
}

export class PipelineByStageDto {
  @ApiProperty({ type: [StageTotalDto] }) stages!: StageTotalDto[];
  @ApiProperty() totalCount!: number;
  @ApiProperty({ type: MoneyDto }) totalValue!: MoneyDto;
}

export class MonthValueDto {
  @ApiProperty({ example: '2026-11' }) month!: string;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
  @ApiProperty() deals!: number;
}

export class RevenueTrendDto {
  @ApiProperty({ type: [MonthValueDto] }) months!: MonthValueDto[];
}

export class TopAgentDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() dealsWon!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
  @ApiPropertyOptional({ nullable: true, type: Number, description: '0–1' })
  winRate!: number | null;
}

export class TopAgentsDto {
  @ApiProperty({ type: [TopAgentDto] }) agents!: TopAgentDto[];
}

export class LeadSourceDto {
  @ApiPropertyOptional({ nullable: true, type: String }) id!: string | null;
  @ApiProperty({ description: '"No source" when none was recorded' })
  name!: string;
  @ApiProperty() clients!: number;
  @ApiProperty() wonDeals!: number;
  @ApiProperty({ type: MoneyDto }) wonValue!: MoneyDto;
}

export class LeadSourcesDto {
  @ApiProperty({ type: [LeadSourceDto] }) sources!: LeadSourceDto[];
}

export class CommissionTotalDto {
  @ApiProperty({ enum: ['PENDING', 'APPROVED', 'PAID'] }) status!: string;
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
}

export class CommissionsDto {
  @ApiProperty({ type: [CommissionTotalDto] }) totals!: CommissionTotalDto[];
}

export class ActivityItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'agent.suspended' }) action!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) actorName!:
    string | null;
  @ApiProperty() entityType!: string;
  @ApiProperty({ format: 'uuid' }) entityId!: string;
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'e.g. the agent name',
  })
  entityName!: string | null;
  @ApiProperty({ format: 'date-time' }) occurredAt!: string;
}

export class RecentActivityDto {
  @ApiProperty({ type: [ActivityItemDto] }) items!: ActivityItemDto[];
}
