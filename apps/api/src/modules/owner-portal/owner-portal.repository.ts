import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;
const OPEN_VIEWINGS = Prisma.sql`('REQUESTED','CONFIRMED')`;

export interface OwnerRow {
  id: string;
  firstName: string;
  lastName: string;
  assignedAgentId: string | null;
}

export interface AgentRow {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  avatarStorageKey: string | null;
  active: boolean;
}

export interface OwnerPropertyRow {
  id: string;
  title: string;
  listingType: string;
  propertyType: string;
  status: string;
  price: string;
  currency: string;
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
  addressLine: string;
  district: string | null;
  city: string;
  postalCode: string | null;
  description: string | null;
  yearBuilt: number | null;
  agentId: string | null;
  coverKey: string | null;
  coverUrl: string | null;
  upcomingViewings: number;
  openDeals: number;
}

export interface OwnerViewingRow {
  id: string;
  scheduledAt: Date;
  durationMinutes: number;
  status: string;
  propertyId: string;
  propertyTitle: string;
  agentFirstName: string;
  agentLastName: string;
}

export interface OwnerDealRow {
  id: string;
  dealType: string;
  stage: string;
  createdAt: Date;
}

export interface PendingOfferRow {
  dealId: string;
  propertyId: string;
  propertyTitle: string;
  madeBy: string;
  dealType: string;
  amount: string;
  currency: string;
  expiresAt: Date | null;
}

export interface EndingContractRow {
  propertyId: string;
  propertyTitle: string;
  endDate: Date;
}

const PROPERTY_SELECT = Prisma.sql`
  SELECT p.id, p.title, p."listingType"::text AS "listingType",
         p."propertyType"::text AS "propertyType", p.status::text AS status,
         p.price::text AS price, p.currency, p.bedrooms, p.bathrooms,
         p."sizeSqm"::text AS "sizeSqm", p."addressLine", p.district, p.city,
         p."postalCode", p.description, p."yearBuilt", p."agentId",
         cover."storageKey" AS "coverKey", cover.url AS "coverUrl",
         (SELECT count(*)::int FROM viewings v
           WHERE v."propertyId" = p.id AND v.status::text IN ${OPEN_VIEWINGS}
             AND v."scheduledAt" >= now()) AS "upcomingViewings",
         (SELECT count(*)::int FROM deals d
           WHERE d."propertyId" = p.id AND d."deletedAt" IS NULL
             AND d.stage::text IN ${OPEN_STAGES}) AS "openDeals"
  FROM properties p
  LEFT JOIN LATERAL (
    SELECT i."storageKey", i.url FROM property_images i
    WHERE i."propertyId" = p.id
    ORDER BY i."isCover" DESC, i."sortOrder", i.id LIMIT 1
  ) cover ON TRUE`;

/** The owner portal's reads (owner-portal.md); always scoped to one owner. */
@Injectable()
export class OwnerPortalRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The live owner record linked to an owner login (§1). */
  ownerOf(userId: string): Promise<OwnerRow | null> {
    return this.prisma.owner.findFirst({
      where: { userId, deletedAt: null },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        assignedAgentId: true,
      },
    });
  }

  async agent(agentProfileId: string): Promise<AgentRow | null> {
    const rows = await this.prisma.$queryRaw<AgentRow[]>`
      SELECT u."firstName", u."lastName", u.email, u.phone,
             u."avatarStorageKey",
             (u.status = 'ACTIVE' AND u."deletedAt" IS NULL) AS active
      FROM agent_profiles a JOIN users u ON u.id = a."userId"
      WHERE a.id = ${agentProfileId}::uuid`;
    return rows[0] ?? null;
  }

  /** Their live properties, newest first (§2; decision 7). */
  properties(ownerId: string): Promise<OwnerPropertyRow[]> {
    return this.prisma.$queryRaw<OwnerPropertyRow[]>`
      ${PROPERTY_SELECT}
      WHERE p."ownerId" = ${ownerId}::uuid AND p."deletedAt" IS NULL
      ORDER BY p."createdAt" DESC, p.id DESC`;
  }

  async property(
    ownerId: string,
    propertyId: string,
  ): Promise<OwnerPropertyRow | null> {
    const rows = await this.prisma.$queryRaw<OwnerPropertyRow[]>`
      ${PROPERTY_SELECT}
      WHERE p.id = ${propertyId}::uuid AND p."ownerId" = ${ownerId}::uuid
        AND p."deletedAt" IS NULL`;
    return rows[0] ?? null;
  }

  photos(propertyId: string) {
    return this.prisma.propertyImage.findMany({
      where: { propertyId },
      orderBy: [{ isCover: 'desc' }, { sortOrder: 'asc' }, { id: 'asc' }],
      select: { storageKey: true, url: true },
    });
  }

  /** Viewings on their live properties; never the client or notes (§2). */
  viewings(ownerId: string, propertyId?: string): Promise<OwnerViewingRow[]> {
    const one = propertyId
      ? Prisma.sql`AND p.id = ${propertyId}::uuid`
      : Prisma.empty;
    return this.prisma.$queryRaw<OwnerViewingRow[]>`
      SELECT v.id, v."scheduledAt", v."durationMinutes", v.status::text AS status,
             p.id AS "propertyId", p.title AS "propertyTitle",
             u."firstName" AS "agentFirstName", u."lastName" AS "agentLastName"
      FROM viewings v
      JOIN properties p ON p.id = v."propertyId"
      JOIN agent_profiles a ON a.id = v."agentId"
      JOIN users u ON u.id = a."userId"
      WHERE p."ownerId" = ${ownerId}::uuid AND p."deletedAt" IS NULL ${one}
      ORDER BY v."scheduledAt" DESC`;
  }

  /** The live deals on one property, newest first. */
  deals(propertyId: string): Promise<OwnerDealRow[]> {
    return this.prisma.$queryRaw<OwnerDealRow[]>`
      SELECT d.id, d."dealType"::text AS "dealType", d.stage::text AS stage,
             d."createdAt"
      FROM deals d
      WHERE d."propertyId" = ${propertyId}::uuid AND d."deletedAt" IS NULL
      ORDER BY d."createdAt" DESC, d.id DESC`;
  }

  offers(dealIds: string[]) {
    return this.prisma.offer.findMany({
      where: { dealId: { in: dealIds } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        dealId: true,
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

  contracts(dealIds: string[]) {
    return this.prisma.contract.findMany({
      where: { dealId: { in: dealIds } },
      select: {
        id: true,
        dealId: true,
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

  /** A live deal on one of their live properties. */
  async ownsDeal(ownerId: string, dealId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT d.id FROM deals d JOIN properties p ON p.id = d."propertyId"
      WHERE d.id = ${dealId}::uuid AND d."deletedAt" IS NULL
        AND p."ownerId" = ${ownerId}::uuid AND p."deletedAt" IS NULL`;
    return rows.length > 0;
  }

  /** Offers waiting for an answer on open deals of their properties. */
  pendingOffers(ownerId: string): Promise<PendingOfferRow[]> {
    return this.prisma.$queryRaw<PendingOfferRow[]>`
      SELECT o."dealId", p.id AS "propertyId", p.title AS "propertyTitle",
             o."madeBy"::text AS "madeBy", d."dealType"::text AS "dealType",
             o.amount::text AS amount, o.currency, o."expiresAt"
      FROM offers o
      JOIN deals d ON d.id = o."dealId"
      JOIN properties p ON p.id = d."propertyId"
      WHERE p."ownerId" = ${ownerId}::uuid AND p."deletedAt" IS NULL
        AND d."deletedAt" IS NULL AND o.status = 'PENDING'
      ORDER BY o."createdAt" DESC`;
  }

  /** Active rentals on their properties that end within `days`. */
  endingContracts(ownerId: string, days: number): Promise<EndingContractRow[]> {
    return this.prisma.$queryRaw<EndingContractRow[]>`
      SELECT p.id AS "propertyId", p.title AS "propertyTitle", c."endDate"
      FROM contracts c
      JOIN deals d ON d.id = c."dealId"
      JOIN properties p ON p.id = d."propertyId"
      WHERE p."ownerId" = ${ownerId}::uuid AND p."deletedAt" IS NULL
        AND d."deletedAt" IS NULL AND c.status = 'ACTIVE'
        AND c."endDate" IS NOT NULL
        AND c."endDate" <= now() + make_interval(days => ${days}::int)
      ORDER BY c."endDate"`;
  }

  async unreadMessages(ownerId: string, userId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count
      FROM conversations c JOIN messages m ON m."conversationId" = c.id
      LEFT JOIN conversation_participants cp
        ON cp."conversationId" = c.id AND cp."userId" = ${userId}::uuid
      WHERE c."ownerId" = ${ownerId}::uuid AND m."senderId" <> ${userId}::uuid
        AND m."deletedAt" IS NULL
        AND m."createdAt" > COALESCE(cp."lastReadAt", '-infinity'::timestamptz)`;
    return rows[0]?.count ?? 0;
  }
}
