import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ActivityType,
  DealStage,
  TaskPriority,
  ViewingStatus,
} from '../../../generated/prisma/client.js';
import { MoneyDto } from '../../../common/dto/money.dto.js';

class RangeDto {
  @ApiProperty({ format: 'date-time' }) start!: string;
  @ApiProperty({ format: 'date-time', description: 'Exclusive' }) end!: string;
}

class CountChangeDto {
  @ApiProperty() count!: number;
  @ApiProperty() previousCount!: number;
  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    description: '% change; null when the previous period had none',
  })
  changePercent!: number | null;
}

class ViewingsFigureDto extends CountChangeDto {
  @ApiProperty({
    description: 'Requested or confirmed, still ahead in the period',
  })
  upcoming!: number;
}

class DealsWonFigureDto {
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
  @ApiProperty() previousCount!: number;
  @ApiProperty({ type: MoneyDto }) previousValue!: MoneyDto;
  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    description: '% change of the value',
  })
  changePercent!: number | null;
}

class ActiveDealsFigureDto {
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto, description: 'Expected value, right now' })
  value!: MoneyDto;
}

/** agent-dashboard.md §3. */
export class AgentSummaryDto {
  @ApiProperty({ type: RangeDto }) period!: RangeDto;
  @ApiProperty() todayViewings!: number;
  @ApiProperty() todayTasks!: number;
  @ApiProperty({ type: ActiveDealsFigureDto })
  activeDeals!: ActiveDealsFigureDto;
  @ApiProperty({ type: ViewingsFigureDto }) viewings!: ViewingsFigureDto;
  @ApiProperty({ type: CountChangeDto }) newLeads!: CountChangeDto;
  @ApiProperty({ type: DealsWonFigureDto }) dealsWon!: DealsWonFigureDto;
}

class RefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

class LinkedRecordDto extends RefDto {
  @ApiProperty({ enum: ['Deal', 'Client', 'Property', 'Owner'] }) type!: string;
}

class ViewingPropertyDto extends RefDto {
  @ApiPropertyOptional({ nullable: true, type: String }) district!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) bedrooms!:
    number | null;
  @ApiPropertyOptional({ nullable: true, type: String }) sizeSqm!:
    string | null;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
}

export class TodayViewingDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiProperty({ format: 'date-time' }) endsAt!: string;
  @ApiProperty({ enum: ViewingStatus }) status!: ViewingStatus;
  @ApiProperty({ type: ViewingPropertyDto }) property!: ViewingPropertyDto;
  @ApiProperty({ type: RefDto }) client!: RefDto;
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: "The client's notes, at most 80 characters",
  })
  clientNote!: string | null;
}

export class TodayViewingsDto {
  @ApiProperty({ type: [TodayViewingDto] }) items!: TodayViewingDto[];
}

export class DueTaskDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiPropertyOptional({ nullable: true, type: String, format: 'date-time' })
  dueAt!: string | null;
  @ApiProperty({ enum: TaskPriority }) priority!: TaskPriority;
  @ApiProperty({ enum: ['Deal', 'Client', 'Property', 'Owner', 'General'] })
  category!: string;
  @ApiPropertyOptional({ nullable: true, type: LinkedRecordDto })
  relatedTo!: LinkedRecordDto | null;
  @ApiProperty({ description: 'HIGH priority or overdue' }) isUrgent!: boolean;
  @ApiProperty() isOverdue!: boolean;
}

export class DueTasksDto {
  @ApiProperty({ type: [DueTaskDto] }) items!: DueTaskDto[];
}

class PipelineDealDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty() clientName!: string;
  @ApiPropertyOptional({ nullable: true, type: MoneyDto })
  value!: MoneyDto | null;
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'Earliest open task',
  })
  nextStep!: string | null;
}

class PipelineStageDto {
  @ApiProperty({ enum: DealStage }) stage!: DealStage;
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) total!: MoneyDto;
  @ApiProperty({ type: [PipelineDealDto], description: 'The 3 largest' })
  deals!: PipelineDealDto[];
}

export class AgentPipelineDto {
  @ApiProperty() activeDeals!: number;
  @ApiProperty({ type: MoneyDto }) totalValue!: MoneyDto;
  @ApiProperty({ type: [PipelineStageDto] }) stages!: PipelineStageDto[];
}

class ActivityItemDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ActivityType }) type!: ActivityType;
  @ApiPropertyOptional({ nullable: true, type: String }) subject!:
    string | null;
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'At most 200 characters',
  })
  body!: string | null;
  @ApiProperty({ format: 'date-time' }) occurredAt!: string;
  @ApiPropertyOptional({ nullable: true, type: LinkedRecordDto })
  record!: LinkedRecordDto | null;
}

export class AgentActivityDto {
  @ApiProperty({ type: [ActivityItemDto] }) items!: ActivityItemDto[];
}

class MonthSalesDto {
  @ApiProperty({ example: '2026-11' }) month!: string;
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
}

class UnpaidCommissionDto {
  @ApiProperty() count!: number;
  @ApiProperty({ type: MoneyDto }) value!: MoneyDto;
}

export class AgentSalesDto {
  @ApiProperty({ example: 2026 }) year!: number;
  @ApiProperty({ description: 'Deals won this calendar year' })
  yearCount!: number;
  @ApiProperty({ type: MoneyDto }) yearValue!: MoneyDto;
  @ApiProperty({
    type: [MonthSalesDto],
    description: 'Last 6 months, oldest first',
  })
  monthly!: MonthSalesDto[];
  @ApiProperty({
    type: UnpaidCommissionDto,
    description: 'Pending and approved commissions (not paid yet)',
  })
  unpaidCommission!: UnpaidCommissionDto;
}
