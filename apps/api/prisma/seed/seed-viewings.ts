import { ViewingStatus } from '../../src/generated/prisma/client.js';
import { daysFromNow, requireId } from './helpers.js';
import type { Db, SeedRefs } from './types.js';

interface ViewingData {
  clientKey: string;
  propertyKey: string;
  status: ViewingStatus;
  inDays: number;
  cancelReason?: string;
}

/** Viewings not tied to a deal: requests, cancellations and no-shows. */
const VIEWINGS: ViewingData[] = [
  {
    clientKey: 'hannah',
    propertyKey: 'jurong-studio',
    status: ViewingStatus.REQUESTED,
    inDays: 2,
  },
  {
    clientKey: 'marcus',
    propertyKey: 'river-valley-condo',
    status: ViewingStatus.CONFIRMED,
    inDays: 4,
  },
  {
    clientKey: 'farah',
    propertyKey: 'holland-townhouse',
    status: ViewingStatus.REQUESTED,
    inDays: 6,
  },
  {
    clientKey: 'hannah',
    propertyKey: 'clementi-apt',
    status: ViewingStatus.CANCELLED,
    inDays: -3,
    cancelReason: 'Client found a unit closer to work.',
  },
  {
    clientKey: 'marcus',
    propertyKey: 'river-valley-condo',
    status: ViewingStatus.NO_SHOW,
    inDays: -9,
  },
];

type ViewingRefs = Pick<SeedRefs, 'properties' | 'clientIds'>;

export async function seedViewings(db: Db, refs: ViewingRefs): Promise<void> {
  await db.viewing.createMany({
    data: VIEWINGS.map((viewing) => {
      const property = refs.properties.get(viewing.propertyKey);
      if (!property) {
        throw new Error(`Unknown property "${viewing.propertyKey}"`);
      }
      return {
        propertyId: property.id,
        agentId: property.agentProfileId,
        clientId: requireId(refs.clientIds, viewing.clientKey),
        status: viewing.status,
        scheduledAt: daysFromNow(viewing.inDays, 8),
        cancelReason: viewing.cancelReason ?? null,
      };
    }),
  });
}
