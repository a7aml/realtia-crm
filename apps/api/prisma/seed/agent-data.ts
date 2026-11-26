import { UserStatus } from '../../src/generated/prisma/client.js';
import { DEMO_ACCOUNTS } from './demo-accounts.js';

export interface AgentData {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  licenseNumber: string;
  commissionRate: string;
  bio: string;
  status: UserStatus;
  /** When the admin created the account. */
  joinedMonthsAgo: number;
}

const [SARAH, DANIEL, AISHA, MARCUS, PRIYA, JASON] = DEMO_ACCOUNTS.agents;

/**
 * Six agents; the first three own the hand-written demo records. Jason is
 * suspended (his history stays, he cannot sign in).
 */
export const AGENTS: AgentData[] = [
  {
    email: SARAH,
    firstName: 'Sarah',
    lastName: 'Lim',
    phone: '+6591234501',
    licenseNumber: 'R012345A',
    commissionRate: '2.00',
    bio: 'Condo and HDB resale specialist in the central region.',
    status: UserStatus.ACTIVE,
    joinedMonthsAgo: 14,
  },
  {
    email: DANIEL,
    firstName: 'Daniel',
    lastName: 'Tan',
    phone: '+6591234502',
    licenseNumber: 'R023456B',
    commissionRate: '1.75',
    bio: 'Landed homes and luxury rentals in the east.',
    status: UserStatus.ACTIVE,
    joinedMonthsAgo: 13,
  },
  {
    email: AISHA,
    firstName: 'Aisha',
    lastName: 'Rahman',
    phone: '+6591234503',
    licenseNumber: 'R034567C',
    commissionRate: '2.25',
    bio: 'First-time buyers and family rentals in the north-east.',
    status: UserStatus.ACTIVE,
    joinedMonthsAgo: 13,
  },
  {
    email: MARCUS,
    firstName: 'Marcus',
    lastName: 'Ng',
    phone: '+6591234504',
    licenseNumber: 'R045678D',
    commissionRate: '2.00',
    bio: 'New launches and investment condos.',
    status: UserStatus.ACTIVE,
    joinedMonthsAgo: 12,
  },
  {
    email: PRIYA,
    firstName: 'Priya',
    lastName: 'Raman',
    phone: '+6591234505',
    licenseNumber: 'R056789E',
    commissionRate: '1.50',
    bio: 'Rentals for relocating families and expatriates.',
    status: UserStatus.ACTIVE,
    joinedMonthsAgo: 9,
  },
  {
    email: JASON,
    firstName: 'Jason',
    lastName: 'Teo',
    phone: '+6591234506',
    licenseNumber: 'R067890F',
    commissionRate: '1.80',
    bio: 'Commercial and shophouse sales.',
    status: UserStatus.SUSPENDED,
    joinedMonthsAgo: 12,
  },
];
