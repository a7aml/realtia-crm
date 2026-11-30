import type { UserRole } from "@/features/auth/types";

// Mirrors the API's account contract
// (apps/api/src/modules/account/dto/account.dto.ts, auth/sessions.controller.ts).
export interface Account {
  id: string;
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  phone: string | null;
  /** 256 px wide; shown cropped to a circle. */
  avatarUrl: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  /** Agents only, read only (account.md §2). */
  agent: {
    licenseNumber: string | null;
    saleCommissionRate: string | null;
    rentalCommissionRate: string | null;
  } | null;
}

export interface AccountChanges {
  firstName?: string;
  lastName?: string;
  phone?: string | null;
}

export interface Session {
  id: string;
  device: string;
  ipAddress: string | null;
  signedInAt: string;
  lastUsedAt: string;
  current: boolean;
}
