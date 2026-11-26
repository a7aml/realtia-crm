import { ForbiddenException } from '@nestjs/common';
import { ClientStatus } from '../../generated/prisma/client.js';
import { ClientErrorCode } from './clients.errors.js';
import { clientsPolicy } from './clients.policy.js';
import type { PreferenceValues } from './clients.types.js';

const S = ClientStatus;

const codeOf = (run: () => void): string | undefined => {
  try {
    run();
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
};

const preferences = (
  overrides: Partial<PreferenceValues> = {},
): PreferenceValues => ({
  listingType: null,
  minBudget: null,
  maxBudget: null,
  currency: 'SGD',
  propertyTypes: [],
  areas: [],
  minBedrooms: null,
  maxBedrooms: null,
  minBathrooms: null,
  minSizeSqm: null,
  maxSizeSqm: null,
  mustHaves: [],
  moveInDate: null,
  ...overrides,
});

describe('clientsPolicy', () => {
  it('lets only agents write', () => {
    expect(() => clientsPolicy.writerAgentId({ kind: 'agency' })).toThrow(
      ForbiddenException,
    );
  });

  it('requires an email or a phone', () => {
    expect(
      codeOf(() =>
        clientsPolicy.assertHasContact({ email: null, phone: null }),
      ),
    ).toBe(ClientErrorCode.CONTACT_REQUIRED);
    expect(
      codeOf(() =>
        clientsPolicy.assertHasContact({ email: null, phone: '+6591234567' }),
      ),
    ).toBeUndefined();
  });

  describe('status', () => {
    it('needs a reason to mark a client lost', () => {
      expect(
        codeOf(() => clientsPolicy.assertTransition(S.ACTIVE, S.LOST, ' ')),
      ).toBe(ClientErrorCode.LOST_REASON_REQUIRED);
      expect(
        codeOf(() =>
          clientsPolicy.assertTransition(S.ACTIVE, S.LOST, 'Bought elsewhere'),
        ),
      ).toBeUndefined();
    });

    it('refuses moves outside the state machine', () => {
      expect(
        codeOf(() => clientsPolicy.assertTransition(S.CLOSED, S.LOST, 'x')),
      ).toBe(ClientErrorCode.INVALID_STATUS_TRANSITION);
      expect(
        codeOf(() => clientsPolicy.assertTransition(S.LEAD, S.CLOSED, null)),
      ).toBe(ClientErrorCode.INVALID_STATUS_TRANSITION);
    });
  });

  it('refuses to delete a client with history', () => {
    expect(codeOf(() => clientsPolicy.assertCanDelete(0))).toBeUndefined();
    expect(codeOf(() => clientsPolicy.assertCanDelete(1))).toBe(
      ClientErrorCode.HAS_HISTORY,
    );
  });

  describe('preference ranges', () => {
    it('accepts equal and open ranges', () => {
      expect(
        codeOf(() =>
          clientsPolicy.assertPreferenceRanges(
            preferences({
              minBudget: '800000.00',
              maxBudget: '800000.00',
              minBedrooms: 2,
              minSizeSqm: '70.00',
            }),
          ),
        ),
      ).toBeUndefined();
    });

    it('names every range that is upside down', () => {
      let fields: string[] = [];
      try {
        clientsPolicy.assertPreferenceRanges(
          preferences({
            minBudget: '1500000',
            maxBudget: '900000',
            minBedrooms: 4,
            maxBedrooms: 2,
            minSizeSqm: '120',
            maxSizeSqm: '80.5',
          }),
        );
      } catch (error) {
        fields = (error as { details: { field: string }[] }).details.map(
          (detail) => detail.field,
        );
      }
      expect(fields).toEqual(['maxBudget', 'maxBedrooms', 'maxSizeSqm']);
    });

    it('compares amounts as numbers, not text', () => {
      expect(
        codeOf(() =>
          clientsPolicy.assertPreferenceRanges(
            preferences({ minBudget: '90000', maxBudget: '100000' }),
          ),
        ),
      ).toBeUndefined();
    });
  });
});
