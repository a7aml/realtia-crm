import { UserRole, UserStatus } from '../../src/generated/prisma/client.js';
import { hashPassword } from '../../src/common/security/password-hasher.js';
import type { PrismaService } from '../../src/prisma/prisma.service.js';

export const TEST_PASSWORD = 'quiet-river-lamp-2026';

interface TestUserOptions {
  email: string;
  role?: UserRole;
  status?: UserStatus;
}

/** Inserts a user directly (bypassing sign-up) for sign-in tests. */
export async function createTestUser(
  prisma: PrismaService,
  options: TestUserOptions,
): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: options.email,
      passwordHash: await hashPassword(TEST_PASSWORD),
      role: options.role ?? UserRole.CLIENT,
      status: options.status ?? UserStatus.ACTIVE,
      firstName: 'Test',
      lastName: 'User',
    },
    select: { id: true },
  });
  return user.id;
}

export interface TestAgent {
  userId: string;
  profileId: string;
}

/** An agent account with its AgentProfile, as an admin would create it. */
export async function createTestAgent(
  prisma: PrismaService,
  email: string,
): Promise<TestAgent> {
  const userId = await createTestUser(prisma, { email, role: UserRole.AGENT });
  const profile = await prisma.agentProfile.create({
    data: { userId },
    select: { id: true },
  });
  return { userId, profileId: profile.id };
}
