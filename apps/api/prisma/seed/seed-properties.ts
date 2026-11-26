import { PropertyStatus } from '../../src/generated/prisma/client.js';
import {
  DEMO_CITY,
  DEMO_COUNTRY,
  DEMO_CURRENCY,
  daysFromNow,
  pickByIndex,
  requireId,
} from './helpers.js';
import { demoImages } from './demo-images.js';
import { PROPERTIES, type PropertyData } from './property-data.js';
import type { Db, IdsByKey, SeededProperty, SeededUsers } from './types.js';

const IMAGES_PER_PROPERTY = 3;

function buildAddress(property: PropertyData, index: number) {
  return {
    addressLine: `${10 + index * 7} ${property.district} Road`,
    city: DEMO_CITY,
    district: property.district,
    postalCode: String(100000 + index * 4111).slice(0, 6),
    country: DEMO_COUNTRY,
  };
}

interface CreatePropertyInput {
  property: PropertyData;
  index: number;
  ownerId: string;
  agentProfileId: string;
}

async function createProperty(db: Db, input: CreatePropertyInput) {
  const { property, index, ownerId, agentProfileId } = input;
  const { key, ownerKey, agentIndex, ...fields } = property;
  const isPublished = property.status !== PropertyStatus.DRAFT;
  return db.property.create({
    data: {
      ...fields,
      ...buildAddress(property, index),
      currency: DEMO_CURRENCY,
      description: `${property.title}. Demo listing for local development.`,
      publishedAt: isPublished ? daysFromNow(-60 + index * 3) : null,
      ownerId,
      agentId: agentProfileId,
      images: { create: demoImages(key, index, IMAGES_PER_PROPERTY) },
    },
    select: { id: true },
  });
}

export async function seedProperties(
  db: Db,
  users: SeededUsers,
  ownerIds: IdsByKey,
): Promise<Map<string, SeededProperty>> {
  const properties = new Map<string, SeededProperty>();
  for (const [index, property] of PROPERTIES.entries()) {
    const agentProfileId = pickByIndex(
      users.agents,
      property.agentIndex,
    ).profileId;
    const created = await createProperty(db, {
      property,
      index,
      ownerId: requireId(ownerIds, property.ownerKey),
      agentProfileId,
    });
    properties.set(property.key, { id: created.id, agentProfileId });
  }
  return properties;
}
