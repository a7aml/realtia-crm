import { UserRole } from '../../src/generated/prisma/client.js';
import { hashPassword } from '../../src/common/security/password-hasher.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demo-accounts.js';
import type { Db, SeededAgent, SeededUsers } from './types.js';

interface PersonData {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
}

interface AgentData extends PersonData {
  licenseNumber: string;
  commissionRate: string;
  bio: string;
}

const [SARAH_EMAIL, DANIEL_EMAIL, AISHA_EMAIL] = DEMO_ACCOUNTS.agents;

const AGENTS: AgentData[] = [
  {
    email: SARAH_EMAIL,
    firstName: 'Sarah',
    lastName: 'Lim',
    phone: '+6591234501',
    licenseNumber: 'R012345A',
    commissionRate: '2.00',
    bio: 'Condo and HDB resale specialist in the central region.',
  },
  {
    email: DANIEL_EMAIL,
    firstName: 'Daniel',
    lastName: 'Tan',
    phone: '+6591234502',
    licenseNumber: 'R023456B',
    commissionRate: '1.75',
    bio: 'Landed homes and luxury rentals in the east.',
  },
  {
    email: AISHA_EMAIL,
    firstName: 'Aisha',
    lastName: 'Rahman',
    phone: '+6591234503',
    licenseNumber: 'R034567C',
    commissionRate: '2.25',
    bio: 'First-time buyers and family rentals in the north-east.',
  },
];

interface CreateUserInput extends PersonData {
  role: UserRole;
  passwordHash: string;
}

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
  const { licenseNumber, commissionRate, bio, ...person } = agent;
  const userId = await createUser(db, {
    ...person,
    role: UserRole.AGENT,
    passwordHash,
  });
  const profile = await db.agentProfile.create({
    data: { userId, licenseNumber, commissionRate, bio },
    select: { id: true },
  });
  return { userId, profileId: profile.id };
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

/** One admin, three agents, and one portal login for a client and an owner. */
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
