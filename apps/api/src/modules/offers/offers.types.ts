import type { OfferParty, OfferStatus } from '../../generated/prisma/client.js';

export interface OfferRow {
  id: string;
  dealId: string;
  parentOfferId: string | null;
  madeBy: OfferParty;
  /** Decimal string. */
  amount: string;
  currency: string;
  status: OfferStatus;
  conditions: string | null;
  expiresAt: Date | null;
  respondedAt: Date | null;
}

export interface NewOffer {
  dealId: string;
  parentOfferId: string | null;
  madeBy: OfferParty;
  amount: string;
  currency: string;
  conditions: string | null;
  expiresAt: Date | null;
  createdById: string;
}
