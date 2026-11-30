import type { Db } from './types.js';

/**
 * The demo agency (agency-settings.md §2). The defaults match the
 * configuration's first-start values (.env.example).
 */
export async function seedAgencySettings(db: Db): Promise<void> {
  await db.agencySettings.create({
    data: {
      id: 1,
      name: 'Realtia Demo Realty',
      branchName: 'Orchard Branch',
      defaultSaleCommissionRate: '2.00',
      defaultRentalCommissionRate: '100.00',
      stuckDealDays: 14,
    },
  });
}
