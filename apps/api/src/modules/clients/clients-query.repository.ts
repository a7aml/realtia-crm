import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { phoneDigits } from '../../common/utils/phone.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  ClientListQuery,
  ClientListRow,
  ClientSort,
} from './clients.types.js';

// Allowlisted sort columns (security rules §3: no user strings as columns).
const SORT_COLUMNS: Record<ClientSort, Prisma.Sql> = {
  name: Prisma.sql`lower(c."firstName" || ' ' || c."lastName")`,
  createdAt: Prisma.sql`c."createdAt"`,
};

/** Same expression as clients_search_trgm_idx, so the index is used. */
const SEARCH_EXPRESSION = Prisma.sql`lower(c."firstName" || ' ' || c."lastName" || ' ' || coalesce(c.email, '') || ' ' || coalesce(c.phone, ''))`;

// "9123 4567" or "+65 9123-4567": search the digits, as phones are stored.
const PHONE_LIKE = /^[+\d\s().-]+$/;
const MIN_PHONE_DIGITS = 3;

function searchTerm(search: string): string {
  const digits = phoneDigits(search);
  return PHONE_LIKE.test(search) && digits.length >= MIN_PHONE_DIGITS
    ? digits
    : search;
}

function conditions(query: ClientListQuery): Prisma.Sql[] {
  const list = [Prisma.sql`c."deletedAt" IS NULL`];
  if (query.scope.kind === 'agent') {
    list.push(
      Prisma.sql`c."assignedAgentId" = ${query.scope.agentProfileId}::uuid`,
    );
  } else if (query.agentId) {
    // The admin filters by the agent's user id, as on the agents pages.
    list.push(
      Prisma.sql`c."assignedAgentId" = (SELECT ap.id FROM agent_profiles ap WHERE ap."userId" = ${query.agentId}::uuid)`,
    );
  }
  if (query.status) {
    list.push(Prisma.sql`c.status = ${query.status}::"ClientStatus"`);
  }
  if (query.intent) {
    list.push(Prisma.sql`c.intent = ${query.intent}::"ClientIntent"`);
  }
  if (query.leadSourceId) {
    list.push(Prisma.sql`c."leadSourceId" = ${query.leadSourceId}::uuid`);
  }
  if (query.search) {
    const pattern = containsPattern(searchTerm(query.search));
    list.push(Prisma.sql`${SEARCH_EXPRESSION} LIKE ${pattern} ESCAPE '\\'`);
  }
  return list;
}

/** Client list: scoped, filtered, searched and paginated in one query. */
@Injectable()
export class ClientsQueryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: ClientListQuery,
  ): Promise<{ rows: ClientListRow[]; total: number }> {
    const where = Prisma.join(conditions(query), ' AND ');
    const direction =
      query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ClientListRow[]>`
        SELECT c.id, c."firstName", c."lastName", c.email, c.phone, c.intent,
               c.status, c."createdAt", ls.name AS "leadSourceName",
               a."userId" AS "agentId", au."firstName" AS "agentFirstName",
               au."lastName" AS "agentLastName"
        FROM clients c
        LEFT JOIN lead_sources ls ON ls.id = c."leadSourceId"
        LEFT JOIN agent_profiles a ON a.id = c."assignedAgentId"
        LEFT JOIN users au ON au.id = a."userId"
        WHERE ${where}
        ORDER BY ${SORT_COLUMNS[query.sort]} ${direction}, c.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM clients c WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }
}
