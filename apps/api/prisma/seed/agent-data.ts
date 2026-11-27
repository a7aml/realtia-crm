import { UserStatus } from '../../src/generated/prisma/client.js';
import { DEMO_ACCOUNTS } from './demo-accounts.js';

export interface AgentData {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  licenseNumber: string;
  /** Percent of the sale price (commissions.md §1). */
  saleCommissionRate: string;
  /** Percent of the monthly rent; 100 = one month. */
  rentalCommissionRate: string;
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
    saleCommissionRate: '2.00',
    rentalCommissionRate: '100.00',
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
    saleCommissionRate: '1.75',
    rentalCommissionRate: '90.00',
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
    saleCommissionRate: '2.25',
    rentalCommissionRate: '100.00',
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
    saleCommissionRate: '2.00',
    rentalCommissionRate: '75.00',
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
    saleCommissionRate: '1.50',
    rentalCommissionRate: '100.00',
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
    saleCommissionRate: '1.80',
    rentalCommissionRate: '80.00',
    bio: 'Commercial and shophouse sales.',
    status: UserStatus.SUSPENDED,
    joinedMonthsAgo: 12,
  },
];
