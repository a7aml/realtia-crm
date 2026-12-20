import type { AiToolSpec } from '../../../common/ai/ai.service.js';
import { Injectable } from '@nestjs/common';
import { toLocalDateTime } from '../../../common/time/local-date-time.js';
import { AgentDashboardService } from '../../agent-dashboard/agent-dashboard.service.js';
import {
  type AssistantTool,
  NO_PARAMETERS,
  type ToolContext,
  type ToolOutcome,
  ToolRisk,
} from './assistant-tool.js';

class NoArguments {}

/** Today's viewings and the tasks due today or overdue (ai-assistant.md §2). */
@Injectable()
export class GetMyDayTool implements AssistantTool<NoArguments> {
  static readonly definition: AiToolSpec = {
    name: 'get_my_day',
    description:
      "The agent's viewings today and their open tasks due today or overdue, in agency time.",
    parameters: { ...NO_PARAMETERS },
  };
  readonly definition = GetMyDayTool.definition;
  readonly risk = ToolRisk.READ;
  readonly argumentsType = NoArguments;

  constructor(private readonly dashboard: AgentDashboardService) {}

  recordIds(): string[] {
    return [];
  }

  async execute(_: NoArguments, context: ToolContext): Promise<ToolOutcome> {
    const [viewings, tasks] = await Promise.all([
      this.dashboard.todayViewings(context.user),
      this.dashboard.dueTasks(context.user),
    ]);
    const local = (iso: string) =>
      toLocalDateTime(new Date(iso), context.timeZone);
    // Names, titles, statuses and times only (§7): no notes or prices.
    const result = {
      viewings: viewings.items.map((viewing) => ({
        id: viewing.id,
        start: local(viewing.scheduledAt),
        end: local(viewing.endsAt),
        status: viewing.status,
        property: { id: viewing.property.id, title: viewing.property.name },
        client: { id: viewing.client.id, name: viewing.client.name },
      })),
      tasks: tasks.items.map((task) => ({
        id: task.id,
        title: task.title,
        due: task.dueAt ? local(task.dueAt) : null,
        priority: task.priority,
        overdue: task.isOverdue,
        record: task.relatedTo
          ? {
              type: task.relatedTo.type.toLowerCase(),
              id: task.relatedTo.id,
              name: task.relatedTo.name,
            }
          : null,
      })),
    };
    const referencedIds = [
      ...result.viewings.flatMap((viewing) => [
        viewing.id,
        viewing.property.id,
        viewing.client.id,
      ]),
      ...result.tasks.flatMap((task) =>
        task.record ? [task.id, task.record.id] : [task.id],
      ),
    ];
    return { result, referencedIds };
  }
}
