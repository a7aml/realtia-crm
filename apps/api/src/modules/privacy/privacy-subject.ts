import { Prisma } from '../../generated/prisma/client.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type {
  ErasurePreviewDto,
  PrivacyBlockerDto,
  PrivacyRecordType,
} from './dto/privacy.dto.js';

/** The client or owner a request is about (pdpa.md §1). */
export interface SubjectRef {
  recordType: PrivacyRecordType;
  id: string;
}

export interface Subject extends SubjectRef {
  firstName: string;
  lastName: string;
  email: string | null;
  userId: string | null;
  agentUserId: string | null;
  erasedAt: Date | null;
}

export const refOf = (row: {
  clientId: string | null;
  ownerId: string | null;
}): SubjectRef =>
  row.clientId
    ? { recordType: 'CLIENT', id: row.clientId }
    : { recordType: 'OWNER', id: row.ownerId as string };

export const columnsOf = (ref: SubjectRef) =>
  ref.recordType === 'CLIENT'
    ? { clientId: ref.id, ownerId: null }
    : { clientId: null, ownerId: ref.id };

export const fullName = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`.trim();

/** pdpa.md §3: the shell's name once the data is erased. */
export const ERASED_NAME = {
  CLIENT: { firstName: 'Erased', lastName: 'client' },
  OWNER: { firstName: 'Erased', lastName: 'owner' },
} as const;

/**
 * The record, with `lock` holding it FOR UPDATE until the transaction ends
 * (so two erasures, or an erasure and a new deal, cannot interleave).
 */
export async function loadSubject(
  db: DbClient,
  ref: SubjectRef,
  lock = false,
): Promise<Subject | null> {
  const table = Prisma.raw(ref.recordType === 'CLIENT' ? 'clients' : 'owners');
  const forUpdate = Prisma.raw(lock ? 'FOR UPDATE OF r' : '');
  const [row] = await db.$queryRaw<Omit<Subject, keyof SubjectRef>[]>`
    SELECT r."firstName", r."lastName", r.email, r."userId", r."erasedAt",
           a."userId" AS "agentUserId"
    FROM ${table} r
    LEFT JOIN agent_profiles a ON a.id = r."assignedAgentId"
    WHERE r.id = ${ref.id}::uuid
    ${forUpdate}`;
  return row ? { ...ref, ...row } : null;
}

/** The client or owner record linked to a portal login. */
export async function subjectOfUser(
  db: DbClient,
  userId: string,
): Promise<SubjectRef | null> {
  const [client, owner] = await Promise.all([
    db.client.findFirst({
      where: { userId, erasedAt: null },
      select: { id: true },
    }),
    db.owner.findFirst({
      where: { userId, erasedAt: null },
      select: { id: true },
    }),
  ]);
  if (client) return { recordType: 'CLIENT', id: client.id };
  if (owner) return { recordType: 'OWNER', id: owner.id };
  return null;
}

const OPEN_STAGES = Prisma.sql`('NEW','VIEWING','OFFER','NEGOTIATION','CONTRACT')`;

/**
 * pdpa.md §3: what still needs the data. An open deal, a SIGNED or ACTIVE
 * contract, or (owners) a listing that is AVAILABLE, RESERVED or
 * UNDER_OFFER.
 */
export async function blockersOf(
  db: DbClient,
  ref: SubjectRef,
): Promise<PrivacyBlockerDto[]> {
  const dealsOf =
    ref.recordType === 'CLIENT'
      ? Prisma.sql`d."clientId" = ${ref.id}::uuid`
      : Prisma.sql`p."ownerId" = ${ref.id}::uuid`;
  const deals = await db.$queryRaw<
    {
      id: string;
      stage: string;
      title: string;
      contractStatus: string | null;
      contractId: string | null;
    }[]
  >`
    SELECT d.id, d.stage::text AS stage, p.title,
           c.status::text AS "contractStatus", c.id AS "contractId"
    FROM deals d
    JOIN properties p ON p.id = d."propertyId"
    LEFT JOIN contracts c ON c."dealId" = d.id
    WHERE ${dealsOf} AND d."deletedAt" IS NULL
      AND (d.stage IN ${OPEN_STAGES} OR c.status IN ('SIGNED','ACTIVE'))
    ORDER BY d."createdAt"`;
  const blockers: PrivacyBlockerDto[] = [];
  for (const deal of deals) {
    if (
      deal.contractId &&
      ['SIGNED', 'ACTIVE'].includes(deal.contractStatus ?? '')
    ) {
      blockers.push({
        kind: 'CONTRACT',
        id: deal.contractId,
        label: `${deal.contractStatus === 'ACTIVE' ? 'Active' : 'Signed'} contract on ${deal.title}`,
      });
    } else {
      blockers.push({
        kind: 'DEAL',
        id: deal.id,
        label: `Open deal on ${deal.title} (${deal.stage})`,
      });
    }
  }
  if (ref.recordType === 'OWNER') {
    const listings = await db.property.findMany({
      where: {
        ownerId: ref.id,
        deletedAt: null,
        status: { in: ['AVAILABLE', 'RESERVED', 'UNDER_OFFER'] },
      },
      select: { id: true, title: true, status: true },
      orderBy: { createdAt: 'asc' },
    });
    for (const listing of listings) {
      blockers.push({
        kind: 'PROPERTY',
        id: listing.id,
        label: `${listing.title} is ${listing.status.replace('_', ' ').toLowerCase()}`,
      });
    }
  }
  return blockers;
}

/** pdpa.md §3: counts of what an erasure removes and keeps, and blockers. */
export async function previewOf(
  db: DbClient,
  subject: Subject,
): Promise<ErasurePreviewDto> {
  const where =
    subject.recordType === 'CLIENT'
      ? { clientId: subject.id }
      : { ownerId: subject.id };
  const isClient = subject.recordType === 'CLIENT';
  const dealWhere = isClient
    ? { clientId: subject.id }
    : { property: { ownerId: subject.id } };
  const [
    documents,
    messages,
    activities,
    tasks,
    viewings,
    saved,
    deals,
    contracts,
    commissions,
    properties,
    blockers,
  ] = await Promise.all([
    db.document.count({ where: { ...where, contractFile: false } }),
    db.message.count({ where: { conversation: where } }),
    db.activity.count({ where }),
    db.task.count({ where }),
    isClient ? db.viewing.count({ where: { clientId: subject.id } }) : 0,
    isClient ? db.savedProperty.count({ where: { clientId: subject.id } }) : 0,
    db.deal.count({ where: dealWhere }),
    db.contract.count({ where: { deal: dealWhere } }),
    db.commission.count({ where: { deal: dealWhere } }),
    isClient ? 0 : db.property.count({ where: { ownerId: subject.id } }),
    blockersOf(db, subject),
  ]);
  const erased = [
    { item: 'Name, email, phone and notes', count: 1 },
    { item: 'Documents (deleted for good)', count: documents },
    { item: 'Messages', count: messages },
    { item: 'Activities (text cleared)', count: activities },
    { item: 'Tasks (text cleared, open ones cancelled)', count: tasks },
  ];
  if (isClient) {
    erased.push(
      { item: 'Viewing notes and feedback', count: viewings },
      { item: 'Saved listings', count: saved },
    );
  }
  if (subject.userId) erased.push({ item: 'Portal login', count: 1 });
  const kept = [
    { item: 'Deals (money records, 7 years)', count: deals },
    { item: 'Contracts and signed PDFs', count: contracts },
    { item: 'Commissions', count: commissions },
  ];
  if (isClient)
    kept.push({ item: 'Viewings (time, status, rating)', count: viewings });
  else kept.push({ item: 'Properties', count: properties });
  return {
    hasLogin: subject.userId !== null,
    erased: erased.filter((row) => row.count > 0),
    kept: kept.filter((row) => row.count > 0),
    blockers,
  };
}
