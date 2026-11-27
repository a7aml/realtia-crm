import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

/** agent-dashboard.md §2. */
export const AGENT_PERIODS = [
  'this-week',
  'this-month',
  'this-quarter',
] as const;
export type AgentPeriod = (typeof AGENT_PERIODS)[number];

export class AgentDashboardQueryDto {
  @ApiPropertyOptional({ enum: AGENT_PERIODS, default: 'this-month' })
  @IsIn(AGENT_PERIODS)
  period: AgentPeriod = 'this-month';
}
