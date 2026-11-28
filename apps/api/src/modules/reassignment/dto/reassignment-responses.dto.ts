import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ReassignmentJobStatus } from '../../../generated/prisma/client.js';

class AgentRefDto {
  @ApiProperty({ format: 'uuid', description: 'User id' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

export class CountsDto {
  @ApiProperty() clients!: number;
  @ApiProperty() owners!: number;
  @ApiProperty() properties!: number;
  @ApiProperty() openDeals!: number;
  @ApiProperty() upcomingViewings!: number;
  @ApiProperty() openTasks!: number;
}

export class ReportDto extends CountsDto {
  @ApiProperty({ description: 'Conflicting viewings cancelled ("Reassigned")' })
  cancelledViewings!: number;
}

class ConflictDto {
  @ApiProperty({ format: 'uuid' }) viewingId!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiProperty() durationMinutes!: number;
  @ApiProperty() propertyTitle!: string;
  @ApiProperty() clientName!: string;
  @ApiProperty({ description: "The target agent's viewing it overlaps" })
  clashesWith!: { id: string; scheduledAt: string; propertyTitle: string };
}

export class ReassignPreviewDto {
  @ApiProperty({ type: AgentRefDto }) target!: AgentRefDto;
  @ApiProperty({ type: CountsDto }) counts!: CountsDto;
  @ApiProperty({ description: 'Records that move, all types' }) total!: number;
  @ApiProperty({ description: 'Above 500 records it runs as a queued job' })
  runsAsJob!: boolean;
  @ApiProperty({ type: [ConflictDto] }) conflicts!: ConflictDto[];
  @ApiProperty({ description: 'Send back with the confirm' }) snapshot!: string;
}

export class ReassignResultDto {
  @ApiProperty({ enum: ['COMPLETED', 'QUEUED'] }) status!: string;
  @ApiPropertyOptional({ format: 'uuid', type: String, nullable: true })
  jobId!: string | null;
  @ApiPropertyOptional({ type: ReportDto, nullable: true })
  report!: ReportDto | null;
}

export class ReassignJobDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ReassignmentJobStatus }) status!: ReassignmentJobStatus;
  @ApiProperty() totalRoots!: number;
  @ApiProperty() doneRoots!: number;
  @ApiPropertyOptional({ type: ReportDto, nullable: true })
  report!: ReportDto | null;
  @ApiPropertyOptional({ nullable: true, type: String }) error!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  finishedAt!: string | null;
}

class UnassignedAgentDto extends AgentRefDto {
  @ApiProperty() clients!: number;
  @ApiProperty() owners!: number;
  @ApiProperty() properties!: number;
  @ApiProperty() openDeals!: number;
}

export class UnassignedWorkDto {
  @ApiProperty({ type: [UnassignedAgentDto] }) items!: UnassignedAgentDto[];
}
