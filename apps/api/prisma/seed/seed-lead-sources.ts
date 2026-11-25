import { requireId } from './helpers.js';
import type { Db, IdsByKey } from './types.js';

const LEAD_SOURCES = [
  { key: 'website', name: 'Website' },
  { key: 'referral', name: 'Referral' },
  { key: 'walk-in', name: 'Walk-in' },
  { key: 'social', name: 'Social media' },
  { key: 'portal', name: 'Listing portal' },
] as const;

export async function seedLeadSources(db: Db): Promise<IdsByKey> {
  const created = await db.leadSource.createManyAndReturn({
    data: LEAD_SOURCES.map(({ name }) => ({ name })),
    select: { id: true, name: true },
  });
  const idByName: IdsByKey = new Map(created.map(({ id, name }) => [name, id]));
  return new Map(
    LEAD_SOURCES.map(({ key, name }) => [key, requireId(idByName, name)]),
  );
}
