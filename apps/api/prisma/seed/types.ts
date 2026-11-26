import type { Prisma, UserStatus } from '../../src/generated/prisma/client.js';

/** A Prisma client or an interactive transaction: every seed step accepts both. */
export type Db = Prisma.TransactionClient;

/** Maps a readable seed key (e.g. "orchard-condo") to the created row id. */
export type IdsByKey = Map<string, string>;

export interface SeededAgent {
  userId: string;
  profileId: string;
  status: UserStatus;
  email: string;
}

export interface SeededUsers {
  adminId: string;
  agents: SeededAgent[];
  clientPortalUserId: string;
  ownerPortalUserId: string;
}

export interface SeededProperty {
  id: string;
  agentProfileId: string;
}

export interface SeedRefs {
  users: SeededUsers;
  leadSourceIds: IdsByKey;
  ownerIds: IdsByKey;
  properties: Map<string, SeededProperty>;
  clientIds: IdsByKey;
}
