import { statSync } from 'node:fs';
import { join } from 'node:path';
import {
  DocumentType,
  ListingType,
  type PrismaClient,
} from '../../src/generated/prisma/client.js';
import { daysFromNow, pickByIndex } from './helpers.js';
import type { SeedRefs } from './types.js';

/**
 * Seed documents point at static sample files in the web app (all marked
 * "SAMPLE"), never at Cloudinary. A key is `demo/documents/<n>/<file>`:
 * unique per row, served as `/demo/documents/<file>` (storage.constants.ts).
 */
const SAMPLE_DIR = join(
  import.meta.dirname,
  '../../../web/public/demo/documents',
);

interface Sample {
  file: string;
  type: DocumentType;
  /** The name the uploader gave the file (shown in lists). */
  name: string;
}

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
};

const sample = (file: string, type: DocumentType, name: string): Sample => ({
  file,
  type,
  name,
});

const CLIENT_SAMPLES: Sample[][] = [
  [
    sample('identity-card.pdf', DocumentType.IDENTITY, 'NRIC copy.pdf'),
    sample('payslip.pdf', DocumentType.FINANCIAL, 'Payslip Nov 2026.pdf'),
  ],
  [
    sample('passport.pdf', DocumentType.IDENTITY, 'Passport copy.pdf'),
    sample(
      'bank-statement.pdf',
      DocumentType.FINANCIAL,
      'Bank statement Oct.pdf',
    ),
  ],
  [
    sample('identity-card.jpg', DocumentType.IDENTITY, 'IC front and back.jpg'),
    sample('loan-approval.pdf', DocumentType.FINANCIAL, 'Loan AIP letter.pdf'),
    sample('renovation-quote.pdf', DocumentType.OTHER, 'Renovation quote.pdf'),
  ],
];

const OWNER_SAMPLES: Sample[][] = [
  [sample('identity-card.pdf', DocumentType.IDENTITY, 'Owner NRIC copy.pdf')],
  [
    sample('passport.pdf', DocumentType.IDENTITY, 'Owner passport.pdf'),
    sample('valuation-report.pdf', DocumentType.OTHER, 'Valuation report.pdf'),
  ],
];

const PROPERTY_SAMPLES: Sample[][] = [
  [
    sample('floor-plan-a.png', DocumentType.FLOOR_PLAN, 'Floor plan.png'),
    sample(
      'title-deed.pdf',
      DocumentType.TITLE_DEED,
      'Certificate of title.pdf',
    ),
  ],
  [
    sample('floor-plan.pdf', DocumentType.FLOOR_PLAN, 'Floor plan.pdf'),
    sample(
      'property-tax-bill.pdf',
      DocumentType.OTHER,
      'Property tax 2026.pdf',
    ),
  ],
  [
    sample('floor-plan-b.png', DocumentType.FLOOR_PLAN, 'Layout plan.png'),
    sample('valuation-report.pdf', DocumentType.OTHER, 'Valuation report.pdf'),
  ],
];

const DEAL_SAMPLES: Record<ListingType, Sample[]> = {
  [ListingType.SALE]: [
    sample('option-to-purchase.pdf', DocumentType.CONTRACT, 'OTP draft.pdf'),
    sample('loan-approval.pdf', DocumentType.FINANCIAL, 'Buyer loan AIP.pdf'),
  ],
  [ListingType.RENT]: [
    sample('letter-of-intent.pdf', DocumentType.OTHER, 'Letter of intent.pdf'),
    sample('tenancy-agreement.pdf', DocumentType.CONTRACT, 'TA draft.pdf'),
  ],
};

const CLIENTS_PER_AGENT = 3;
const OWNERS_PER_AGENT = 2;
const PROPERTIES_PER_AGENT = 3;
const DEALS_PER_AGENT = 2;
/** Every this many rows, one is deleted (for the admin "Deleted" filter). */
const DELETED_EVERY = 17;

interface Attach {
  sample: Sample;
  uploadedById: string;
  clientId?: string;
  ownerId?: string;
  propertyId?: string;
  dealId?: string;
}

function sizeOf(file: string): number {
  try {
    return statSync(join(SAMPLE_DIR, file)).size;
  } catch {
    throw new Error(`Seed sample file missing: ${join(SAMPLE_DIR, file)}`);
  }
}

/** Files on clients, owners, properties and deals of every active agent. */
export async function seedDocuments(
  prisma: PrismaClient,
  refs: Pick<SeedRefs, 'users'>,
): Promise<void> {
  const { users } = refs;
  const rows: Attach[] = [];

  for (const agent of users.agents.filter((a) => a.status === 'ACTIVE')) {
    const byAgent = { assignedAgentId: agent.profileId, deletedAt: null };
    const [clients, owners, properties, deals] = await Promise.all([
      prisma.client.findMany({
        where: { ...byAgent, userId: null },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        take: CLIENTS_PER_AGENT,
      }),
      prisma.owner.findMany({
        where: { ...byAgent, userId: null },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        take: OWNERS_PER_AGENT,
      }),
      prisma.property.findMany({
        where: { agentId: agent.profileId, deletedAt: null },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        take: PROPERTIES_PER_AGENT,
      }),
      prisma.deal.findMany({
        where: { agentId: agent.profileId, deletedAt: null },
        select: { id: true, dealType: true },
        orderBy: { createdAt: 'asc' },
        take: DEALS_PER_AGENT,
      }),
    ]);
    const uploadedById = agent.userId;
    clients.forEach(({ id }, i) => {
      for (const s of pickByIndex(CLIENT_SAMPLES, i)) {
        rows.push({ sample: s, uploadedById, clientId: id });
      }
    });
    owners.forEach(({ id }, i) => {
      for (const s of pickByIndex(OWNER_SAMPLES, i)) {
        rows.push({ sample: s, uploadedById, ownerId: id });
      }
    });
    properties.forEach(({ id }, i) => {
      for (const s of pickByIndex(PROPERTY_SAMPLES, i)) {
        rows.push({ sample: s, uploadedById, propertyId: id });
      }
    });
    for (const { id, dealType } of deals) {
      for (const s of DEAL_SAMPLES[dealType]) {
        rows.push({ sample: s, uploadedById, dealId: id });
      }
    }
  }

  // Files the demo client and owner uploaded through their portals.
  const [portalClient, portalOwner] = await Promise.all([
    prisma.client.findUnique({
      where: { userId: users.clientPortalUserId },
      select: { id: true },
    }),
    prisma.owner.findUnique({
      where: { userId: users.ownerPortalUserId },
      select: { id: true, properties: { select: { id: true }, take: 1 } },
    }),
  ]);
  if (portalClient) {
    const uploadedById = users.clientPortalUserId;
    rows.push(
      {
        sample: sample('identity-card.jpg', DocumentType.IDENTITY, 'My IC.jpg'),
        uploadedById,
        clientId: portalClient.id,
      },
      {
        sample: sample('payslip.pdf', DocumentType.FINANCIAL, 'Payslip.pdf'),
        uploadedById,
        clientId: portalClient.id,
      },
    );
  }
  if (portalOwner) {
    const uploadedById = users.ownerPortalUserId;
    rows.push({
      sample: sample('identity-card.pdf', DocumentType.IDENTITY, 'My NRIC.pdf'),
      uploadedById,
      ownerId: portalOwner.id,
    });
    const property = portalOwner.properties[0];
    if (property) {
      rows.push({
        sample: sample(
          'title-deed.pdf',
          DocumentType.TITLE_DEED,
          'Title deed.pdf',
        ),
        uploadedById,
        propertyId: property.id,
      });
    }
  }

  await prisma.document.createMany({
    data: rows.map(({ sample: s, ...record }, index) => {
      const createdAt = daysFromNow(-(2 + ((index * 7) % 60)), 2 + (index % 8));
      const deleted = index % DELETED_EVERY === DELETED_EVERY - 1;
      return {
        ...record,
        type: s.type,
        fileName: s.name,
        mimeType: MIME[s.file.split('.').pop() ?? ''] ?? 'application/pdf',
        sizeBytes: sizeOf(s.file),
        storageKey: `demo/documents/${index + 1}/${s.file}`,
        createdAt,
        // Created 2+ days ago, so a delete yesterday always comes after.
        deletedAt: deleted ? daysFromNow(-1) : null,
      };
    }),
  });
}
