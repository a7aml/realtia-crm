import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { phoneDigits } from '../../common/utils/phone.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  OwnerListQuery,
  OwnerListRow,
  OwnerSort,
} from './owners.types.js';

// Allowlisted sort columns (security rules §3: no user strings as columns).
const SORT_COLUMNS: Record<OwnerSort, Prisma.Sql> = {
  name: Prisma.sql`lower(o."firstName" || ' ' || o."lastName")`,
  createdAt: Prisma.sql`o."createdAt"`,
};

/** Same expression as owners_search_trgm_idx, so the index is used. */
const SEARCH_EXPRESSION = Prisma.sql`lower(o."firstName" || ' ' || o."lastName" || ' ' || coalesce(o.email, '') || ' ' || coalesce(o.phone, ''))`;

// "9123 4567" or "+65 9123-4567": search the digits, as phones are stored.
const PHONE_LIKE = /^[+\d\s().-]+$/;
const MIN_PHONE_DIGITS = 3;

function searchTerm(search: string): string {
  const digits = phoneDigits(search);
  return PHONE_LIKE.test(search) && digits.length >= MIN_PHONE_DIGITS
    ? digits
    : search;
}

/** Owner list: scoped, filtered, searched and paginated in one query. */
@Injectable()
export class OwnersQueryRepository {
  constructor(private readonly prisma: PrismaService) {}

  private where(query: OwnerListQuery): Prisma.Sql {
    const conditions = [Prisma.sql`o."deletedAt" IS NULL`];
    if (query.scope.kind === 'agent') {
      conditions.push(
        Prisma.sql`o."assignedAgentId" = ${query.scope.agentProfileId}::uuid`,
      );
    } else if (query.agentId) {
      // The admin filters by the agent's user id, as on the agents pages.
      conditions.push(
        Prisma.sql`o."assignedAgentId" = (SELECT ap.id FROM agent_profiles ap WHERE ap."userId" = ${query.agentId}::uuid)`,
      );
    }
    if (query.type) {
      conditions.push(Prisma.sql`o.type = ${query.type}::"OwnerType"`);
    }
    if (query.search) {
      const pattern = containsPattern(searchTerm(query.search));
      conditions.push(
        Prisma.sql`${SEARCH_EXPRESSION} LIKE ${pattern} ESCAPE '\\'`,
      );
    }
    return Prisma.join(conditions, ' AND ');
  }

  async list(
    query: OwnerListQuery,
  ): Promise<{ rows: OwnerListRow[]; total: number }> {
    const direction =
      query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const where = this.where(query);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<OwnerListRow[]>`
        SELECT o.id, o.type, o."firstName", o."lastName", o.email, o.phone,
               o."createdAt", a."userId" AS "agentId",
               au."firstName" AS "agentFirstName", au."lastName" AS "agentLastName",
               (SELECT count(*) FROM properties p
                WHERE p."ownerId" = o.id AND p."deletedAt" IS NULL)::int AS "propertyCount"
        FROM owners o
        LEFT JOIN agent_profiles a ON a.id = o."assignedAgentId"
        LEFT JOIN users au ON au.id = a."userId"
        WHERE ${where}
        ORDER BY ${SORT_COLUMNS[query.sort]} ${direction}, o.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM owners o WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }
}
