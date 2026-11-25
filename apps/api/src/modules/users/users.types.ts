import type { UserRole, UserStatus } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';

/** Fields needed to check a sign-in. Never leaves the API. */
export interface UserCredentials extends AuthUser {
  passwordHash: string;
  status: UserStatus;
  emailVerifiedAt: Date | null;
}

export interface CreateUserData {
  email: string;
  passwordHash: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  emailVerifiedAt?: Date;
}
