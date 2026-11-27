import type {
  ContractStatus,
  ContractType,
} from '../../generated/prisma/client.js';

/** A contract as one query reads it. Money as decimal strings. */
export interface ContractRow {
  id: string;
  dealId: string;
  type: ContractType;
  status: ContractStatus;
  price: string;
  currency: string;
  deposit: string | null;
  startDate: Date;
  endDate: Date | null;
  signedAt: Date | null;
  terms: string | null;
  terminationReason: string | null;
  documentId: string | null;
  documentKey: string | null;
}

export interface ContractFields {
  price: string;
  currency: string;
  deposit: string | null;
  startDate: Date;
  endDate: Date | null;
  terms: string | null;
}

export interface NewContract extends ContractFields {
  dealId: string;
  type: ContractType;
}
