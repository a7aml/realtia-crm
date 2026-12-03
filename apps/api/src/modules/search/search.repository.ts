import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { containsPattern } from '../../common/pagination/pagination-query.dto.js';
import { phoneDigits } from '../../common/utils/phone.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { RecordScope } from '../access/record-scope.js';
import { SHARED_STATUSES } from '../properties/property-status.machine.js';

/** Results per type (decisions). */
export const RESULTS_PER_TYPE = 5;

// The same expressions as the trigram indexes, so the indexes are used:
// clients_search_trgm_idx, owners_search_trgm_idx, properties_search_trgm_idx.
const CLIENT_TEXT = Prisma.sql`lower(c."firstName" || ' ' || c."lastName" || ' ' || coalesce(c.email, '') || ' ' || coalesce(c.phone, ''))`;
const OWNER_TEXT = Prisma.sql`lower(o."firstName" || ' ' || o."lastName" || ' ' || coalesce(o.email, '') || ' ' || coalesce(o.phone, ''))`;
const PROPERTY_TEXT = Prisma.sql`lower(p.title || ' ' || p."addressLine" || ' ' || coalesce(p."postalCode", '') || ' ' || coalesce(p.district, ''))`;

const SHARED = Prisma.join(
  SHARED_STATUSES.map((status) => Prisma.sql`${status}::"PropertyStatus"`),
);

// "9123 4567" or "+65 9123-4567": match the digits, as phones are stored.
const PHONE_LIKE = /^[+\d\s().-]+$/;
const MIN_PHONE_DIGITS = 3;

/** The text to match: digits for a phone number, else the words typed. */
export function searchTerm(query: string): string {
  const digits = phoneDigits(query);
  return PHONE_LIKE.test(query) && digits.length >= MIN_PHONE_DIGITS
    ? digits
    : query.toLowerCase();
}

/**
 * Best first: names that start with the text, then the closest trigram
 * match, then alphabetical (global-search.md §1).
 */
const rank = (name: Prisma.Sql, text: Prisma.Sql, term: string) =>
  Prisma.sql`(lower(${name}) LIKE ${`${term}%`}) DESC, similarity(${text}, ${term}) DESC, lower(${name})`;

export interface ClientHitRow {
  id: string;
  name: string;
  status: string;
  agentName: string | null;
}
export interface OwnerHitRow {
  id: string;
  name: string;
  propertyCount: number;
  agentName: string | null;
}
export interface PropertyHitRow {
  id: string;
  title: string;
  status: string;
  listingType: string;
  price: string;
  currency: string;
  agentProfileId: string | null;
}
export interface DealHitRow {
  id: string;
  propertyTitle: string;
  clientName: string;
  stage: string;
}

type Group<T> = { rows: T[]; total: number };

const AGENT_NAME = Prisma.sql`au."firstName" || ' ' || au."lastName"`;

@Injectable()
export class SearchRepository {
  constructor(private readonly prisma: PrismaService) {}

  private async group<T>(
    select: Prisma.Sql,
    from: Prisma.Sql,
    where: Prisma.Sql,
    order: Prisma.Sql,
  ): Promise<Group<T>> {
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<T[]>`
        SELECT ${select} ${from} WHERE ${where}
        ORDER BY ${order} LIMIT ${RESULTS_PER_TYPE}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total ${from} WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** §3: an agent's own clients; admins all. */
  clients(term: string, scope: RecordScope): Promise<Group<ClientHitRow>> {
    const own =
      scope.kind === 'agent'
        ? Prisma.sql`AND c."assignedAgentId" = ${scope.agentProfileId}::uuid`
        : Prisma.empty;
    const name = Prisma.sql`c."firstName" || ' ' || c."lastName"`;
    return this.group(
      Prisma.sql`c.id, ${name} AS name, c.status::text AS status, ${AGENT_NAME} AS "agentName"`,
      Prisma.sql`FROM clients c
        LEFT JOIN agent_profiles ap ON ap.id = c."assignedAgentId"
        LEFT JOIN users au ON au.id = ap."userId"`,
      Prisma.sql`c."deletedAt" IS NULL ${own}
        AND ${CLIENT_TEXT} LIKE ${containsPattern(term)} ESCAPE '\\'`,
      rank(name, CLIENT_TEXT, term),
    );
  }

  /** §3: an agent's own owners; admins all. */
  owners(term: string, scope: RecordScope): Promise<Group<OwnerHitRow>> {
    const own =
      scope.kind === 'agent'
        ? Prisma.sql`AND o."assignedAgentId" = ${scope.agentProfileId}::uuid`
        : Prisma.empty;
    const name = Prisma.sql`o."firstName" || ' ' || o."lastName"`;
    return this.group(
      Prisma.sql`o.id, ${name} AS name, ${AGENT_NAME} AS "agentName",
        (SELECT count(*)::int FROM properties x
         WHERE x."ownerId" = o.id AND x."deletedAt" IS NULL) AS "propertyCount"`,
      Prisma.sql`FROM owners o
        LEFT JOIN agent_profiles ap ON ap.id = o."assignedAgentId"
        LEFT JOIN users au ON au.id = ap."userId"`,
      Prisma.sql`o."deletedAt" IS NULL ${own}
        AND ${OWNER_TEXT} LIKE ${containsPattern(term)} ESCAPE '\\'`,
      rank(name, OWNER_TEXT, term),
    );
  }

  /** §3: an agent's own listings and other agents' shared ones. */
  properties(term: string, scope: RecordScope): Promise<Group<PropertyHitRow>> {
    const visible =
      scope.kind === 'agent'
        ? Prisma.sql`AND (p."agentId" = ${scope.agentProfileId}::uuid OR p.status IN (${SHARED}))`
        : Prisma.empty;
    return this.group(
      Prisma.sql`p.id, p.title, p.status::text AS status,
        p."listingType"::text AS "listingType", p.price::text AS price,
        p.currency, p."agentId" AS "agentProfileId"`,
      Prisma.sql`FROM properties p`,
      Prisma.sql`p."deletedAt" IS NULL ${visible}
        AND ${PROPERTY_TEXT} LIKE ${containsPattern(term)} ESCAPE '\\'`,
      rank(Prisma.sql`p.title`, PROPERTY_TEXT, term),
    );
  }

  /**
   * §3: an agent's own deals and deals on their listings, matched on the
   * property's title or the client's name. The indexed expressions find
   * the candidates; the narrower test keeps only title and name matches.
   */
  deals(term: string, scope: RecordScope): Promise<Group<DealHitRow>> {
    const pattern = containsPattern(term);
    const visible =
      scope.kind === 'agent'
        ? Prisma.sql`AND (d."agentId" = ${scope.agentProfileId}::uuid OR p."agentId" = ${scope.agentProfileId}::uuid)`
        : Prisma.empty;
    const clientName = Prisma.sql`c."firstName" || ' ' || c."lastName"`;
    return this.group(
      Prisma.sql`d.id, p.title AS "propertyTitle", ${clientName} AS "clientName",
        d.stage::text AS stage`,
      Prisma.sql`FROM deals d
        JOIN properties p ON p.id = d."propertyId"
        JOIN clients c ON c.id = d."clientId"`,
      Prisma.sql`d."deletedAt" IS NULL ${visible} AND (
        (${PROPERTY_TEXT} LIKE ${pattern} ESCAPE '\\' AND lower(p.title) LIKE ${pattern} ESCAPE '\\')
        OR (${CLIENT_TEXT} LIKE ${pattern} ESCAPE '\\' AND lower(${clientName}) LIKE ${pattern} ESCAPE '\\'))`,
      Prisma.sql`(lower(p.title) LIKE ${`${term}%`} OR lower(${clientName}) LIKE ${`${term}%`}) DESC,
        d."updatedAt" DESC, d.id`,
    );
  }
}
