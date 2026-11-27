import { Prisma } from '../../generated/prisma/client.js';
import type { MoneyDto } from '../../common/dto/money.dto.js';
import type { AuditSnapshot } from '../audit/audit.service.js';
import type {
  AgentDetailDto,
  AgentListItemDto,
  AgentStatsDto,
} from './dto/agent-responses.dto.js';
import type {
  AgentListRow,
  AgentRecord,
  AgentStatsRow,
} from './agents.types.js';

/** Decimal string → fixed 2-decimal string, without going through a float. */
export function toMoney(amount: string, currency: string): MoneyDto {
  return { amount: new Prisma.Decimal(amount).toFixed(2), currency };
}

function baseFields(agent: Omit<AgentRecord, 'mustChangePassword'>) {
  return {
    id: agent.id,
    firstName: agent.firstName,
    lastName: agent.lastName,
    email: agent.email,
    phone: agent.phone,
    licenseNumber: agent.licenseNumber,
    saleCommissionRate: agent.saleCommissionRate,
    rentalCommissionRate: agent.rentalCommissionRate,
    status: agent.status,
    lastLoginAt: agent.lastLoginAt?.toISOString() ?? null,
    createdAt: agent.createdAt.toISOString(),
  };
}

export function toListItem(
  row: AgentListRow,
  currency: string,
): AgentListItemDto {
  return {
    ...baseFields(row),
    activeDeals: row.activeDeals,
    wonThisMonth: toMoney(row.wonThisMonth, currency),
  };
}

function toStats(stats: AgentStatsRow, currency: string): AgentStatsDto {
  return {
    activeClients: stats.activeClients,
    activeDeals: stats.activeDeals,
    wonThisMonth: {
      count: stats.wonMonthCount,
      value: toMoney(stats.wonMonthValue, currency),
    },
    wonThisYear: {
      count: stats.wonYearCount,
      value: toMoney(stats.wonYearValue, currency),
    },
    pendingCommissions: {
      count: stats.pendingCommissionCount,
      value: toMoney(stats.pendingCommissionValue, currency),
    },
  };
}

export function toDetail(
  agent: AgentRecord,
  stats: AgentStatsRow,
  currency: string,
): AgentDetailDto {
  return {
    ...baseFields(agent),
    mustChangePassword: agent.mustChangePassword,
    stats: toStats(stats, currency),
  };
}

/** What the audit log stores about an agent (no secrets by construction). */
export function toAuditSnapshot(agent: AgentRecord): AuditSnapshot {
  return {
    email: agent.email,
    firstName: agent.firstName,
    lastName: agent.lastName,
    phone: agent.phone,
    licenseNumber: agent.licenseNumber,
    saleCommissionRate: agent.saleCommissionRate,
    rentalCommissionRate: agent.rentalCommissionRate,
    status: agent.status,
  };
}
