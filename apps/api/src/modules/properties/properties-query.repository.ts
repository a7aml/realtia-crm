import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RecordScope } from '../access/record-scope.js';
import type {
  PropertyListQuery,
  PropertyListRow,
  PropertySort,
} from './properties.types.js';
import { SHARED_STATUSES } from './property-status.machine.js';

// Allowlisted sort columns (security rules §3: no user strings as columns).
const SORT_COLUMNS: Record<PropertySort, Prisma.Sql> = {
  createdAt: Prisma.sql`p."createdAt"`,
  price: Prisma.sql`p.price`,
};

const MAX_DISTRICTS = 200;

const SHARED = Prisma.join(
  SHARED_STATUSES.map((status) => Prisma.sql`${status}::"PropertyStatus"`),
);

/** Who may read which listings: the SQL twin of readableWhere(). */
function scopeCondition(scope: RecordScope, mineOnly: boolean): Prisma.Sql {
  if (scope.kind === 'agency') return Prisma.sql`TRUE`;
  const own = Prisma.sql`p."agentId" = ${scope.agentProfileId}::uuid`;
  return mineOnly ? own : Prisma.sql`(${own} OR p.status IN (${SHARED}))`;
}

function filterConditions(query: PropertyListQuery): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  if (query.scope.kind === 'agency' && query.agentId) {
    conditions.push(
      Prisma.sql`p."agentId" = (SELECT ap.id FROM agent_profiles ap WHERE ap."userId" = ${query.agentId}::uuid)`,
    );
  }
  if (query.status) {
    conditions.push(Prisma.sql`p.status = ${query.status}::"PropertyStatus"`);
  }
  if (query.listingType) {
    conditions.push(
      Prisma.sql`p."listingType" = ${query.listingType}::"ListingType"`,
    );
  }
  if (query.propertyType) {
    conditions.push(
      Prisma.sql`p."propertyType" = ${query.propertyType}::"PropertyType"`,
    );
  }
  if (query.minPrice) {
    conditions.push(Prisma.sql`p.price >= ${query.minPrice}::numeric`);
  }
  if (query.maxPrice) {
    conditions.push(Prisma.sql`p.price <= ${query.maxPrice}::numeric`);
  }
  if (query.district) {
    // Same expression as properties_live_district_idx.
    conditions.push(Prisma.sql`lower(p.district) = lower(${query.district})`);
  }
  if (query.minBedrooms !== undefined) {
    conditions.push(Prisma.sql`p.bedrooms >= ${query.minBedrooms}`);
  }
  if (query.search) {
    // properties_title_trgm_idx serves ILIKE on the title.
    conditions.push(
      Prisma.sql`p.title ILIKE ${containsPattern(query.search)} ESCAPE '\\'`,
    );
  }
  return conditions;
}

/** Listing search: scoped, filtered and paginated in one query. */
@Injectable()
export class PropertiesQueryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: PropertyListQuery,
  ): Promise<{ rows: PropertyListRow[]; total: number }> {
    const where = Prisma.join(
      [
        Prisma.sql`p."deletedAt" IS NULL`,
        scopeCondition(query.scope, query.listing === 'mine'),
        ...filterConditions(query),
      ],
      ' AND ',
    );
    const direction =
      query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<PropertyListRow[]>`
        SELECT p.id, p.title, p.status, p."listingType", p."propertyType",
               p.price::text AS price, p.currency, p.city, p.district,
               p.bedrooms, p.bathrooms, p."sizeSqm"::text AS "sizeSqm",
               p."createdAt", p."agentId" AS "agentProfileId",
               a."userId" AS "agentId", au."firstName" AS "agentFirstName",
               au."lastName" AS "agentLastName",
               cover."storageKey" AS "coverKey", cover.url AS "coverUrl"
        FROM properties p
        LEFT JOIN agent_profiles a ON a.id = p."agentId"
        LEFT JOIN users au ON au.id = a."userId"
        LEFT JOIN property_images cover
          ON cover."propertyId" = p.id AND cover."isCover"
        WHERE ${where}
        ORDER BY ${SORT_COLUMNS[query.sort]} ${direction}, p.id
        LIMIT ${query.pageSize} OFFSET ${(query.page - 1) * query.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM properties p WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** Districts of the listings the user may read, for the filter menu. */
  async districts(scope: RecordScope): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ district: string }[]>`
      SELECT DISTINCT ON (lower(p.district)) p.district
      FROM properties p
      WHERE p."deletedAt" IS NULL AND p.district IS NOT NULL
        AND ${scopeCondition(scope, false)}
      ORDER BY lower(p.district)
      LIMIT ${MAX_DISTRICTS}`;
    return rows.map((row) => row.district);
  }
}
