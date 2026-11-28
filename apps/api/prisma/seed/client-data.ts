import {
  ClientIntent,
  ClientStatus,
  ListingType,
  PropertyType,
} from '../../src/generated/prisma/client.js';

export interface PreferenceData {
  listingType: ListingType;
  minBudget: string;
  maxBudget: string;
  propertyTypes: PropertyType[];
  areas: string[];
  minBedrooms: number;
  mustHaves: string[];
}

export interface ClientData {
  key: string;
  firstName: string;
  lastName: string;
  phone: string;
  intent: ClientIntent;
  status: ClientStatus;
  leadSourceKey: string;
  agentIndex: number;
  preference: PreferenceData;
  lostReason?: string;
  hasPortalLogin?: boolean;
}

const { BUY, RENT, BOTH } = ClientIntent;
const { LEAD, ACTIVE, CLOSED, LOST } = ClientStatus;
const { CONDO, APARTMENT, HOUSE, STUDIO, TOWNHOUSE } = PropertyType;

const salePreference = (
  minBudget: string,
  maxBudget: string,
  areas: string[],
  propertyTypes: PropertyType[] = [CONDO, APARTMENT],
): PreferenceData => ({
  listingType: ListingType.SALE,
  minBudget,
  maxBudget,
  propertyTypes,
  areas,
  minBedrooms: 2,
  mustHaves: ['near-mrt'],
});

const rentPreference = (
  minBudget: string,
  maxBudget: string,
  areas: string[],
  propertyTypes: PropertyType[] = [APARTMENT, CONDO, STUDIO],
): PreferenceData => ({
  listingType: ListingType.RENT,
  minBudget,
  maxBudget,
  propertyTypes,
  areas,
  minBedrooms: 1,
  mustHaves: ['furnished'],
});

/**
 * The first seven clients are used by the deals in deal-plans.ts. The first
 * client matches the client portal login in seed-users.
 */
export const CLIENTS: ClientData[] = [
  {
    key: 'wei-jie',
    firstName: 'Wei Jie',
    lastName: 'Ong',
    phone: '+6598765401',
    intent: BUY,
    status: ACTIVE,
    leadSourceKey: 'website',
    agentIndex: 0,
    preference: salePreference('2800000.00', '3400000.00', [
      'Orchard',
      'River Valley',
    ]),
    hasPortalLogin: true,
  },
  {
    key: 'priya',
    firstName: 'Priya',
    lastName: 'Nair',
    phone: '+6598765402',
    intent: BUY,
    status: CLOSED,
    leadSourceKey: 'referral',
    agentIndex: 0,
    preference: salePreference(
      '6000000.00',
      '7000000.00',
      ['Bukit Timah', 'Holland Village'],
      [HOUSE, TOWNHOUSE],
    ),
  },
  {
    key: 'james',
    firstName: 'James',
    lastName: 'Teo',
    phone: '+6598765403',
    intent: RENT,
    status: ACTIVE,
    leadSourceKey: 'propertyguru',
    agentIndex: 1,
    preference: rentPreference('3500.00', '4500.00', [
      'Tiong Bahru',
      'River Valley',
    ]),
  },
  {
    key: 'nurul',
    firstName: 'Nurul',
    lastName: 'Huda',
    phone: '+6598765404',
    intent: BUY,
    status: ACTIVE,
    leadSourceKey: 'facebook',
    agentIndex: 1,
    preference: salePreference('1800000.00', '2100000.00', [
      'Novena',
      'Toa Payoh',
    ]),
  },
  {
    key: 'chen-family',
    firstName: 'Kevin',
    lastName: 'Chen',
    phone: '+6598765405',
    intent: BOTH,
    status: ACTIVE,
    leadSourceKey: 'walk-in',
    agentIndex: 2,
    preference: salePreference('1300000.00', '1600000.00', [
      'Marine Parade',
      'Katong',
    ]),
  },
  {
    key: 'sophie',
    firstName: 'Sophie',
    lastName: 'Martin',
    phone: '+6598765406',
    intent: RENT,
    status: LOST,
    leadSourceKey: '99co',
    agentIndex: 2,
    preference: rentPreference('2800.00', '3300.00', ['Tampines', 'Pasir Ris']),
    lostReason: 'Relocated to another country before signing.',
  },
  {
    key: 'arjun',
    firstName: 'Arjun',
    lastName: 'Menon',
    phone: '+6598765407',
    intent: BUY,
    status: LEAD,
    leadSourceKey: 'website',
    agentIndex: 2,
    preference: salePreference('550000.00', '700000.00', [
      'Punggol',
      'Sengkang',
    ]),
  },
  {
    key: 'hannah',
    firstName: 'Hannah',
    lastName: 'Koh',
    phone: '+6598765408',
    intent: RENT,
    status: LEAD,
    leadSourceKey: 'instagram',
    agentIndex: 2,
    preference: rentPreference('2400.00', '2900.00', [
      'Jurong East',
      'Clementi',
    ]),
  },
  {
    key: 'marcus',
    firstName: 'Marcus',
    lastName: 'Lee',
    phone: '+6598765409',
    intent: RENT,
    status: LEAD,
    leadSourceKey: 'referral',
    agentIndex: 0,
    preference: rentPreference(
      '6000.00',
      '7000.00',
      ['River Valley', 'Orchard'],
      [CONDO],
    ),
  },
  {
    key: 'farah',
    firstName: 'Farah',
    lastName: 'Aziz',
    phone: '+6598765410',
    intent: BUY,
    status: LEAD,
    leadSourceKey: 'walk-in',
    agentIndex: 0,
    preference: salePreference(
      '3500000.00',
      '4200000.00',
      ['Holland Village', 'Bukit Timah'],
      [TOWNHOUSE, HOUSE],
    ),
  },
];
