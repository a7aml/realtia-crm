import { Injectable } from '@nestjs/common';
import { Prisma, UserStatus } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateUserData, UserCredentials } from './users.types.js';

const UNIQUE_VIOLATION = 'P2002';

/** Safe to return to clients: never includes the password hash. */
const AUTH_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  firstName: true,
  lastName: true,
} satisfies Prisma.UserSelect;

const CREDENTIALS_SELECT = {
  ...AUTH_USER_SELECT,
  passwordHash: true,
  status: true,
  emailVerifiedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Only for the password check during sign-in. */
  findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    return this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: CREDENTIALS_SELECT,
    });
  }

  /** A user who may use the app right now: active and not deleted. */
  findActiveById(id: string): Promise<AuthUser | null> {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null, status: UserStatus.ACTIVE },
      select: AUTH_USER_SELECT,
    });
  }

  findUnverifiedByEmail(email: string): Promise<AuthUser | null> {
    return this.prisma.user.findFirst({
      where: { email, deletedAt: null, emailVerifiedAt: null },
      select: AUTH_USER_SELECT,
    });
  }

  /** Null when the email is already taken (also under a concurrent sign-up). */
  async create(data: CreateUserData): Promise<AuthUser | null> {
    try {
      return await this.prisma.user.create({
        data: {
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role,
          firstName: data.firstName,
          lastName: data.lastName,
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          status: UserStatus.ACTIVE,
        },
        select: AUTH_USER_SELECT,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return null;
      }
      throw error;
    }
  }

  async markEmailVerified(id: string, verifiedAt: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { emailVerifiedAt: verifiedAt },
    });
  }

  async recordSignIn(id: string, signedInAt: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { lastLoginAt: signedInAt },
    });
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}
