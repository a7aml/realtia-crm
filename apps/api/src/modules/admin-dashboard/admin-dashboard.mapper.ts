import { toMoney } from '../agents/agents.mapper.js';
import type {
  LeadSourceRow,
  RevenueRow,
  StageRow,
  TopAgentRow,
} from '../reporting/reporting.repository.js';
import type { ActivityRow } from './admin-dashboard-sections.repository.js';
import { winRate } from './admin-dashboard.calculations.js';
import type {
  ActivityItemDto,
  LeadSourceDto,
  PipelineByStageDto,
  TopAgentDto,
} from './dto/dashboard-responses.dto.js';

export const PIPELINE_STAGES = [
  'NEW',
  'VIEWING',
  'OFFER',
  'NEGOTIATION',
  'CONTRACT',
];
const NO_SOURCE = 'No source';

/** Revenue rows (per type + ROLLUP total) → sale, rent and total. */
export function revenueParts(rows: RevenueRow[]) {
  const value = (match: (row: RevenueRow) => boolean) =>
    rows.find(match)?.value ?? '0';
  return {
    total: value((row) => row.dealType === null),
    sale: value((row) => row.dealType === 'SALE'),
    rent: value((row) => row.dealType === 'RENT'),
  };
}

/** Every open stage in pipeline order (zero when empty) plus the ROLLUP total. */
export function toPipeline(
  rows: StageRow[],
  currency: string,
): PipelineByStageDto {
  const total = rows.find((row) => row.stage === null);
  return {
    stages: PIPELINE_STAGES.map((stage) => {
      const row = rows.find((candidate) => candidate.stage === stage);
      return {
        stage,
        count: row?.count ?? 0,
        value: toMoney(row?.value ?? '0', currency),
      };
    }),
    totalCount: total?.count ?? 0,
    totalValue: toMoney(total?.value ?? '0', currency),
  };
}

export function toTopAgent(row: TopAgentRow, currency: string): TopAgentDto {
  return {
    id: row.id,
    name: `${row.firstName} ${row.lastName}`,
    dealsWon: row.won,
    value: toMoney(row.value, currency),
    winRate: winRate(row.won, row.lost),
  };
}

export function toLeadSource(
  row: LeadSourceRow,
  currency: string,
): LeadSourceDto {
  return {
    id: row.id,
    name: row.name ?? NO_SOURCE,
    clients: row.clients,
    wonDeals: row.wonDeals,
    wonValue: toMoney(row.wonValue, currency),
  };
}

/** The name recorded in the audit snapshot (after, else before), if any. */
function snapshotName(changes: ActivityRow['changes']): string | null {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes))
    return null;
  const snapshot = (changes.after ?? changes.before) as Record<
    string,
    unknown
  > | null;
  if (!snapshot || typeof snapshot !== 'object') return null;
  const { firstName, lastName } = snapshot;
  return typeof firstName === 'string' && typeof lastName === 'string'
    ? `${firstName} ${lastName}`
    : null;
}

export function toActivity(row: ActivityRow): ActivityItemDto {
  return {
    id: row.id,
    action: row.action,
    actorName:
      row.actorFirstName && row.actorLastName
        ? `${row.actorFirstName} ${row.actorLastName}`
        : null,
    entityType: row.entityType,
    entityId: row.entityId,
    // The snapshot names the entity as it was; a password reset records no
    // snapshot, so the account's current name is used.
    entityName:
      snapshotName(row.changes) ??
      (row.entityFirstName && row.entityLastName
        ? `${row.entityFirstName} ${row.entityLastName}`
        : null),
    occurredAt: row.createdAt.toISOString(),
  };
}
