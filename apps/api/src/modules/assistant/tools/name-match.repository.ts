import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { SHARED_STATUSES } from '../../properties/property-status.machine.js';

/**
 * How alike a spoken or typed name must be to count as "close" (pg_trgm
 * word similarity, 0 to 1). 0.45 catches one or two wrong letters ("Cloe
 * Ang", "Hafeez") without listing unrelated names.
 */
export const CLOSE_MATCH_THRESHOLD = 0.45;
const PER_TYPE = 3;
/** Only names nearly as close as the best one ("Hafeez Ismail" is not "Rajesh Ismail"). */
export const CLOSE_MATCH_GAP = 0.08;

export type CloseMatchType = 'client' | 'owner' | 'property' | 'deal';

export interface CloseMatchRow {
  type: CloseMatchType;
  id: string;
  label: string;
  similarity: number;
}

const SHARED = Prisma.join(
  SHARED_STATUSES.map((status) => Prisma.sql`${status}::"PropertyStatus"`),
);

/**
 * Names spelled like what the agent said, among their own records (and
 * listings shared with every agent), for the assistant to ask "did you
 * mean…?". Only used when the exact search found nothing of that type.
 */
@Injectable()
export class NameMatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async closeMatches(
    agentProfileId: string,
    term: string,
    types: readonly CloseMatchType[],
  ): Promise<CloseMatchRow[]> {
    const text = term.toLowerCase();
    const queries: Prisma.Sql[] = [];
    const like = (expression: Prisma.Sql) =>
      Prisma.sql`word_similarity(${text}, lower(${expression}))`;
    if (types.includes('client')) {
      const name = Prisma.sql`c."firstName" || ' ' || c."lastName"`;
      queries.push(Prisma.sql`(SELECT 'client' AS type, c.id::text AS id,
          ${name} AS label, ${like(name)} AS similarity
        FROM clients c
        WHERE c."deletedAt" IS NULL AND c."assignedAgentId" = ${agentProfileId}::uuid
          AND ${like(name)} >= ${CLOSE_MATCH_THRESHOLD}
        ORDER BY similarity DESC LIMIT ${PER_TYPE})`);
    }
    if (types.includes('owner')) {
      const name = Prisma.sql`o."firstName" || ' ' || o."lastName"`;
      queries.push(Prisma.sql`(SELECT 'owner' AS type, o.id::text AS id,
          ${name} AS label, ${like(name)} AS similarity
        FROM owners o
        WHERE o."deletedAt" IS NULL AND o."assignedAgentId" = ${agentProfileId}::uuid
          AND ${like(name)} >= ${CLOSE_MATCH_THRESHOLD}
        ORDER BY similarity DESC LIMIT ${PER_TYPE})`);
    }
    if (types.includes('property')) {
      const title = Prisma.sql`p.title`;
      queries.push(Prisma.sql`(SELECT 'property' AS type, p.id::text AS id,
          p.title AS label, ${like(title)} AS similarity
        FROM properties p
        WHERE p."deletedAt" IS NULL
          AND (p."agentId" = ${agentProfileId}::uuid OR p.status IN (${SHARED}))
          AND ${like(title)} >= ${CLOSE_MATCH_THRESHOLD}
        ORDER BY similarity DESC LIMIT ${PER_TYPE})`);
    }
    if (types.includes('deal')) {
      const name = Prisma.sql`c."firstName" || ' ' || c."lastName"`;
      queries.push(Prisma.sql`(SELECT 'deal' AS type, d.id::text AS id,
          ${name} || ' · ' || p.title AS label,
          greatest(${like(name)}, ${like(Prisma.sql`p.title`)}) AS similarity
        FROM deals d
        JOIN clients c ON c.id = d."clientId"
        JOIN properties p ON p.id = d."propertyId"
        WHERE d."deletedAt" IS NULL AND d."agentId" = ${agentProfileId}::uuid
          AND greatest(${like(name)}, ${like(Prisma.sql`p.title`)}) >= ${CLOSE_MATCH_THRESHOLD}
        ORDER BY similarity DESC LIMIT ${PER_TYPE})`);
    }
    if (queries.length === 0) return [];
    const rows = await this.prisma.$queryRaw<CloseMatchRow[]>`
      ${Prisma.join(queries, ' UNION ALL ')}`;
    return nearBest(
      rows.map((row) => ({ ...row, similarity: Number(row.similarity) })),
    );
  }
}

/** Per type, the names within CLOSE_MATCH_GAP of the closest one. */
export function nearBest(rows: CloseMatchRow[]): CloseMatchRow[] {
  const best = new Map<CloseMatchType, number>();
  for (const row of rows) {
    best.set(row.type, Math.max(best.get(row.type) ?? 0, row.similarity));
  }
  return rows.filter(
    (row) => row.similarity >= (best.get(row.type) ?? 0) - CLOSE_MATCH_GAP,
  );
}
