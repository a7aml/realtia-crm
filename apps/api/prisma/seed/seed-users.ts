import { UserRole, UserStatus } from '../../src/generated/prisma/client.js';
import { hashPassword } from '../../src/common/security/password-hasher.js';
import { AGENTS, type AgentData } from './agent-data.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demo-accounts.js';
import { daysFromNow } from './helpers.js';
import type { Db, SeededAgent, SeededUsers } from './types.js';

interface PersonData {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
}

interface CreateUserInput extends PersonData {
  role: UserRole;
  passwordHash: string;
  status?: UserStatus;
  createdAt?: Date;
  lastLoginAt?: Date;
}

const DAYS_PER_MONTH = 30;

async function createUser(db: Db, input: CreateUserInput): Promise<string> {
  const user = await db.user.create({
    data: { ...input, emailVerifiedAt: new Date() },
    select: { id: true },
  });
  return user.id;
}

async function createAgent(
  db: Db,
  agent: AgentData,
  passwordHash: string,
): Promise<SeededAgent> {
  const {
    licenseNumber,
    saleCommissionRate,
    rentalCommissionRate,
    bio,
    joinedMonthsAgo,
    ...person
  } = agent;
  const userId = await createUser(db, {
    ...person,
    role: UserRole.AGENT,
    passwordHash,
    createdAt: daysFromNow(-joinedMonthsAgo * DAYS_PER_MONTH),
    // Every demo agent has used the app; the suspended one stopped a month ago.
    lastLoginAt: daysFromNow(agent.status === UserStatus.ACTIVE ? -1 : -35),
  });
  const profile = await db.agentProfile.create({
    data: {
      userId,
      licenseNumber,
      saleCommissionRate,
      rentalCommissionRate,
      bio,
    },
    select: { id: true },
  });
  return {
    userId,
    profileId: profile.id,
    status: agent.status,
    email: agent.email,
  };
}

const ADMIN: PersonData = {
  email: DEMO_ACCOUNTS.admin,
  firstName: 'Maya',
  lastName: 'Chen',
  phone: '+6591234500',
};

/** Must match the first client in seed-clients. */
const CLIENT_PORTAL_USER: PersonData = {
  email: DEMO_ACCOUNTS.client,
  firstName: 'Wei Jie',
  lastName: 'Ong',
  phone: '+6598765401',
};

/** Must match the first owner in seed-owners. */
const OWNER_PORTAL_USER: PersonData = {
  email: DEMO_ACCOUNTS.owner,
  firstName: 'Kumar',
  lastName: 'Pillai',
  phone: '+6598765501',
};

/** One admin, six agents (one suspended), and a portal login each for a client and an owner. */
export async function seedUsers(db: Db): Promise<SeededUsers> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const withRole = (person: PersonData, role: UserRole) =>
    createUser(db, { ...person, role, passwordHash });

  const adminId = await withRole(ADMIN, UserRole.ADMIN);
  const agents: SeededAgent[] = [];
  for (const agent of AGENTS) {
    agents.push(await createAgent(db, agent, passwordHash));
  }
  const clientPortalUserId = await withRole(
    CLIENT_PORTAL_USER,
    UserRole.CLIENT,
  );
  const ownerPortalUserId = await withRole(OWNER_PORTAL_USER, UserRole.OWNER);
  return { adminId, agents, clientPortalUserId, ownerPortalUserId };
}
