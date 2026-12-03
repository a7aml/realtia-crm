import { Injectable } from '@nestjs/common';
import type { DbClient } from '../../prisma/transaction-runner.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { normalizeEmail } from '../../common/utils/normalize-email.js';
import { UsersRepository } from './users.repository.js';
import type { CreateUserData, UserCredentials } from './users.types.js';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  findCredentials(email: string): Promise<UserCredentials | null> {
    return this.users.findCredentialsByEmail(normalizeEmail(email));
  }

  findActiveById(id: string): Promise<AuthUser | null> {
    return this.users.findActiveById(id);
  }

  /** Null when the email is already registered. */
  create(data: CreateUserData, db?: DbClient): Promise<AuthUser | null> {
    return this.users.create(
      {
        email: normalizeEmail(data.email),
        passwordHash: data.passwordHash,
        role: data.role,
        firstName: data.firstName,
        lastName: data.lastName,
      },
      db,
    );
  }

  findCredentialsById(id: string): Promise<UserCredentials | null> {
    return this.users.findCredentialsById(id);
  }

  setOwnPassword(id: string, passwordHash: string): Promise<void> {
    return this.users.setOwnPassword(id, passwordHash);
  }

  recordSignIn(id: string): Promise<void> {
    return this.users.recordSignIn(id, new Date());
  }
}
