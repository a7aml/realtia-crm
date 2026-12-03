import { Injectable } from '@nestjs/common';
import {
  type ListingType,
  Prisma,
  type PropertyType,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { PreferenceValues } from '../clients/clients.types.js';

/** client-portal.md §2: only available listings are public. */
const PUBLIC = Prisma.sql`p.status = 'AVAILABLE'::"PropertyStatus" AND p."deletedAt" IS NULL`;

const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;

export type ListingSort = 'newest' | 'price-asc' | 'price-desc';

export interface ListingFilter {
  listingType: ListingType | null;
  propertyType: PropertyType | null;
  minPrice: string | null;
  maxPrice: string | null;
  minBedrooms: number | null;
  district: string | null;
}

/** A listing card, as anyone may see it (no owner, no unit). */
export interface ListingCardRow {
  id: string;
  title: string;
  listingType: ListingType;
  propertyType: PropertyType;
  status: string;
  price: string;
  currency: string;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  district: string | null;
  city: string;
  addressLine: string;
  publishedAt: Date | null;
  coverKey: string | null;
  coverUrl: string | null;
  agentFirstName: string | null;
  agentLastName: string | null;
  agentAvatarKey: string | null;
}

export interface ListingDetailRow extends ListingCardRow {
  description: string | null;
  features: string[];
  yearBuilt: number | null;
}

export interface ClientDealRow {
  id: string;
  stage: string;
  dealType: string;
  updatedAt: Date;
  propertyId: string;
  propertyTitle: string;
  propertyDistrict: string | null;
}

export interface PortalClientRow {
  id: string;
  firstName: string;
  lastName: string;
  status: string;
  assignedAgentId: string | null;
}

export interface PortalAgentRow {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  avatarStorageKey: string | null;
  active: boolean;
}

export interface ClientViewingRow {
  id: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: string;
  cancelReason: string | null;
  propertyId: string;
  propertyTitle: string;
  propertyDistrict: string | null;
  agentFirstName: string;
  agentLastName: string;
}

const CARD = Prisma.sql`
  p.id, p.title, p."listingType", p."propertyType", p.status::text AS status,
  p.price::text AS price, p.currency, p.bedrooms, p.bathrooms,
  p."sizeSqm"::text AS "sizeSqm", p.district, p.city, p."addressLine",
  p."publishedAt",
  cover."storageKey" AS "coverKey", cover.url AS "coverUrl",
  au."firstName" AS "agentFirstName", au."lastName" AS "agentLastName",
  au."avatarStorageKey" AS "agentAvatarKey"`;

const CARD_FROM = Prisma.sql`
  FROM properties p
  LEFT JOIN agent_profiles ap ON ap.id = p."agentId"
  LEFT JOIN users au ON au.id = ap."userId"
  LEFT JOIN LATERAL (
    SELECT i."storageKey", i.url FROM property_images i
    WHERE i."propertyId" = p.id
    ORDER BY i."isCover" DESC, i."sortOrder", i.id LIMIT 1
  ) cover ON TRUE`;

const SORTS: Record<ListingSort, Prisma.Sql> = {
  newest: Prisma.sql`p."publishedAt" DESC NULLS LAST, p.id DESC`,
  'price-asc': Prisma.sql`p.price ASC, p.id`,
  'price-desc': Prisma.sql`p.price DESC, p.id`,
};

function filterSql(filter: ListingFilter): Prisma.Sql {
  const list = [PUBLIC];
  if (filter.listingType) {
    list.push(
      Prisma.sql`p."listingType" = ${filter.listingType}::"ListingType"`,
    );
  }
  if (filter.propertyType) {
    list.push(
      Prisma.sql`p."propertyType" = ${filter.propertyType}::"PropertyType"`,
    );
  }
  if (filter.minPrice) {
    list.push(Prisma.sql`p.price >= ${filter.minPrice}::numeric`);
  }
  if (filter.maxPrice) {
    list.push(Prisma.sql`p.price <= ${filter.maxPrice}::numeric`);
  }
  if (filter.minBedrooms !== null) {
    list.push(Prisma.sql`p.bedrooms >= ${filter.minBedrooms}`);
  }
  if (filter.district) {
    list.push(Prisma.sql`p.district = ${filter.district}`);
  }
  return Prisma.join(list, ' AND ');
}

@Injectable()
export class PortalRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** §2: available listings, filtered and paged. */
  async listings(
    filter: ListingFilter,
    sort: ListingSort,
    page: { page: number; pageSize: number },
  ): Promise<{ rows: ListingCardRow[]; total: number }> {
    const where = filterSql(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ListingCardRow[]>`
        SELECT ${CARD} ${CARD_FROM} WHERE ${where}
        ORDER BY ${SORTS[sort]}
        LIMIT ${page.pageSize} OFFSET ${(page.page - 1) * page.pageSize}`,
      this.prisma.$queryRaw<{ total: number }[]>`
        SELECT count(*)::int AS total FROM properties p WHERE ${where}`,
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }

  /** Districts with available listings (the filter's options). */
  async districts(): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ district: string }[]>`
      SELECT DISTINCT p.district FROM properties p
      WHERE ${PUBLIC} AND p.district IS NOT NULL ORDER BY p.district`;
    return rows.map((row) => row.district);
  }

  /** An available listing; anything else is not found to the public. */
  async listing(id: string): Promise<ListingDetailRow | null> {
    const rows = await this.prisma.$queryRaw<ListingDetailRow[]>`
      SELECT ${CARD}, p.description, p.features, p."yearBuilt"
      ${CARD_FROM} WHERE p.id = ${id}::uuid AND ${PUBLIC}`;
    return rows[0] ?? null;
  }

  listingPhotos(propertyId: string) {
    return this.prisma.propertyImage.findMany({
      where: { propertyId },
      orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: { storageKey: true, url: true },
    });
  }

  /** The client record linked to a client account (client-portal.md §1). */
  clientOf(userId: string): Promise<PortalClientRow | null> {
    return this.prisma.client
      .findFirst({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          status: true,
          assignedAgentId: true,
        },
      })
      .then((row) => row ?? null);
  }

  async agent(agentProfileId: string): Promise<PortalAgentRow | null> {
    const rows = await this.prisma.$queryRaw<PortalAgentRow[]>`
      SELECT u."firstName", u."lastName", u.email, u.phone,
             u."avatarStorageKey",
             (u.status = 'ACTIVE' AND u."deletedAt" IS NULL) AS active
      FROM agent_profiles a JOIN users u ON u.id = a."userId"
      WHERE a.id = ${agentProfileId}::uuid`;
    return rows[0] ?? null;
  }

  /** Saved listings, newest saved first; ones no longer public included. */
  saved(clientId: string) {
    return this.prisma.$queryRaw<(ListingCardRow & { savedAt: Date })[]>`
      SELECT ${CARD}, s."createdAt" AS "savedAt"
      ${CARD_FROM}
      JOIN saved_properties s ON s."propertyId" = p.id
      WHERE s."clientId" = ${clientId}::uuid AND p."deletedAt" IS NULL
      ORDER BY s."createdAt" DESC`;
  }

  async savedIds(clientId: string): Promise<string[]> {
    const rows = await this.prisma.savedProperty.findMany({
      where: { clientId },
      select: { propertyId: true },
    });
    return rows.map((row) => row.propertyId);
  }

  async isPublic(propertyId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM properties p WHERE p.id = ${propertyId}::uuid AND ${PUBLIC}`;
    return rows.length === 1;
  }

  async save(clientId: string, propertyId: string): Promise<void> {
    await this.prisma.savedProperty.upsert({
      where: { clientId_propertyId: { clientId, propertyId } },
      create: { clientId, propertyId },
      update: {},
    });
  }

  async unsave(clientId: string, propertyId: string): Promise<void> {
    await this.prisma.savedProperty.deleteMany({
      where: { clientId, propertyId },
    });
  }

  /** §3: the client's viewings; never the agent's notes or feedback. */
  clientViewings(clientId: string) {
    return this.prisma.$queryRaw<ClientViewingRow[]>`
      SELECT v.id, v."scheduledAt", v."durationMinutes", v.status::text AS status,
             v."cancelReason", p.id AS "propertyId", p.title AS "propertyTitle",
             p.district AS "propertyDistrict",
             u."firstName" AS "agentFirstName", u."lastName" AS "agentLastName"
      FROM viewings v
      JOIN properties p ON p.id = v."propertyId"
      JOIN agent_profiles a ON a.id = v."agentId"
      JOIN users u ON u.id = a."userId"
      WHERE v."clientId" = ${clientId}::uuid
      ORDER BY v."scheduledAt" DESC`;
  }

  /** Home (§2): open deals with their stage. */
  openDeals(clientId: string) {
    return this.prisma.$queryRaw<
      { id: string; stage: string; propertyId: string; propertyTitle: string }[]
    >`
      SELECT d.id, d.stage::text AS stage, p.id AS "propertyId", p.title AS "propertyTitle"
      FROM deals d JOIN properties p ON p.id = d."propertyId"
      WHERE d."clientId" = ${clientId}::uuid AND d."deletedAt" IS NULL
        AND d.stage::text IN ${OPEN_STAGES}
      ORDER BY d."updatedAt" DESC LIMIT 5`;
  }

  /** Home (§2): unread messages in the client's conversation. */
  async unreadMessages(clientId: string, userId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count
      FROM conversations c JOIN messages m ON m."conversationId" = c.id
      LEFT JOIN conversation_participants cp
        ON cp."conversationId" = c.id AND cp."userId" = ${userId}::uuid
      WHERE c."clientId" = ${clientId}::uuid AND m."senderId" <> ${userId}::uuid
        AND m."deletedAt" IS NULL
        AND m."createdAt" > COALESCE(cp."lastReadAt", '-infinity'::timestamptz)`;
    return rows[0]?.count ?? 0;
  }

  /** Home (§2): new available listings that fit the client's preferences. */
  matches(preferences: PreferenceValues, excludeIds: string[], limit: number) {
    const list = [PUBLIC];
    if (preferences.listingType) {
      list.push(
        Prisma.sql`p."listingType" = ${preferences.listingType}::"ListingType"`,
      );
    }
    if (preferences.minBudget) {
      list.push(Prisma.sql`p.price >= ${preferences.minBudget}::numeric`);
    }
    if (preferences.maxBudget) {
      list.push(Prisma.sql`p.price <= ${preferences.maxBudget}::numeric`);
    }
    if (preferences.propertyTypes.length > 0) {
      list.push(
        Prisma.sql`p."propertyType"::text IN (${Prisma.join(preferences.propertyTypes)})`,
      );
    }
    if (preferences.areas.length > 0) {
      list.push(Prisma.sql`p.district IN (${Prisma.join(preferences.areas)})`);
    }
    if (preferences.minBedrooms !== null) {
      list.push(Prisma.sql`p.bedrooms >= ${preferences.minBedrooms}`);
    }
    if (excludeIds.length > 0) {
      list.push(
        Prisma.sql`p.id NOT IN (${Prisma.join(excludeIds.map((id) => Prisma.sql`${id}::uuid`))})`,
      );
    }
    return this.prisma.$queryRaw<ListingCardRow[]>`
      SELECT ${CARD} ${CARD_FROM} WHERE ${Prisma.join(list, ' AND ')}
      ORDER BY p."publishedAt" DESC NULLS LAST, p.id DESC LIMIT ${limit}`;
  }

  /** Part 2 (§2): the client's deals, open first, then latest. */
  clientDeals(clientId: string) {
    return this.prisma.$queryRaw<ClientDealRow[]>`
      SELECT d.id, d.stage::text AS stage, d."dealType"::text AS "dealType",
             d."updatedAt", p.id AS "propertyId", p.title AS "propertyTitle",
             p.district AS "propertyDistrict"
      FROM deals d JOIN properties p ON p.id = d."propertyId"
      WHERE d."clientId" = ${clientId}::uuid AND d."deletedAt" IS NULL
      ORDER BY (d.stage::text IN ${OPEN_STAGES}) DESC, d."updatedAt" DESC`;
  }

  /** One of the client's deals with its agent; never commission or notes. */
  async clientDeal(clientId: string, dealId: string) {
    const rows = await this.prisma.$queryRaw<
      (ClientDealRow & {
        agentFirstName: string;
        agentLastName: string;
        propertyPrice: string;
        currency: string;
      })[]
    >`
      SELECT d.id, d.stage::text AS stage, d."dealType"::text AS "dealType",
             d."updatedAt", p.id AS "propertyId", p.title AS "propertyTitle",
             p.district AS "propertyDistrict", p.price::text AS "propertyPrice",
             d.currency, u."firstName" AS "agentFirstName", u."lastName" AS "agentLastName"
      FROM deals d
      JOIN properties p ON p.id = d."propertyId"
      JOIN agent_profiles a ON a.id = d."agentId"
      JOIN users u ON u.id = a."userId"
      WHERE d.id = ${dealId}::uuid AND d."clientId" = ${clientId}::uuid
        AND d."deletedAt" IS NULL`;
    return rows[0] ?? null;
  }

  /** The offers of a deal, oldest first (never who typed them, or notes). */
  dealOffers(dealId: string) {
    return this.prisma.offer.findMany({
      where: { dealId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        madeBy: true,
        amount: true,
        currency: true,
        status: true,
        conditions: true,
        expiresAt: true,
        respondedAt: true,
        createdAt: true,
      },
    });
  }

  /** The deal's contract and its signed PDF, if any. */
  dealContract(dealId: string) {
    return this.prisma.contract.findUnique({
      where: { dealId },
      select: {
        id: true,
        type: true,
        status: true,
        price: true,
        currency: true,
        deposit: true,
        startDate: true,
        endDate: true,
        signedAt: true,
        document: {
          select: { id: true, storageKey: true, deletedAt: true },
        },
      },
    });
  }

  /** The agent's view (§5 decisions): a client's saved listings. */
  savedOfClient(clientId: string) {
    return this.prisma.$queryRaw<
      { id: string; title: string; status: string; savedAt: Date }[]
    >`
      SELECT p.id, p.title, p.status::text AS status, s."createdAt" AS "savedAt"
      FROM saved_properties s JOIN properties p ON p.id = s."propertyId"
      WHERE s."clientId" = ${clientId}::uuid AND p."deletedAt" IS NULL
      ORDER BY s."createdAt" DESC`;
  }
}
