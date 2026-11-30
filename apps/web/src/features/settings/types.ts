// Mirrors the API's settings contract (apps/api/src/modules/settings/dto/settings.dto.ts).
export interface Agency {
  name: string;
  branchName: string | null;
}

export interface Settings extends Agency {
  defaultSaleCommissionRate: string;
  defaultRentalCommissionRate: string;
  stuckDealDays: number;
  /** Read only, from configuration. */
  currency: string;
  timeZone: string;
  version: number;
  updatedAt: string;
  updatedByName: string | null;
}

export interface SettingsInput extends Agency {
  version: number;
  defaultSaleCommissionRate: number;
  defaultRentalCommissionRate: number;
  stuckDealDays: number;
}
