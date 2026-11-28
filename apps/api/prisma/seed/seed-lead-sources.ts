import { requireId } from './helpers.js';
import type { Db, IdsByKey } from './types.js';

/** The default sources, in dropdown order (lead-sources.md §3). */
const LEAD_SOURCES = [
  { key: 'propertyguru', name: 'PropertyGuru' },
  { key: '99co', name: '99.co' },
  { key: 'facebook', name: 'Facebook' },
  { key: 'instagram', name: 'Instagram' },
  { key: 'referral', name: 'Referral' },
  { key: 'walk-in', name: 'Walk-in' },
  { key: 'website', name: 'Website' },
  { key: 'other', name: 'Other' },
] as const;

export async function seedLeadSources(db: Db): Promise<IdsByKey> {
  const created = await db.leadSource.createManyAndReturn({
    data: LEAD_SOURCES.map(({ key, name }, index) => ({
      name,
      sortOrder: (index + 1) * 10,
      // "Other" is always available (lead-sources.md decisions).
      isSystem: key === 'other',
    })),
    select: { id: true, name: true },
  });
  const idByName: IdsByKey = new Map(created.map(({ id, name }) => [name, id]));
  return new Map(
    LEAD_SOURCES.map(({ key, name }) => [key, requireId(idByName, name)]),
  );
}
