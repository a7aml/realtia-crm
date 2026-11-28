export interface LeadSourceRecord {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
  isSystem: boolean;
}

/** A source with its numbers for a period (lead-sources.md §1). */
export interface LeadSourceStatsRow extends LeadSourceRecord {
  /** Clients created in the period with this source. */
  clients: number;
  /** Deals won in the period whose client has this source. */
  wonDeals: number;
  /** Clients of this source, all time (delete check). */
  totalClients: number;
}
